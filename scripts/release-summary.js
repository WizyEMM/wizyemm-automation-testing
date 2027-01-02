#!/usr/bin/env node

/**
 * Release summary for a run across several instances (Prod Release Check).
 *
 *   node scripts/release-summary.js merge   combine every instance's allure-results into
 *                                           ./allure-results, grouped by instance
 *   node scripts/release-summary.js slack   post one summary message for all instances
 *
 * Env: INSTANCES (comma list), GITHUB_RUN_ID, ARTIFACTS_DIR (default "artifacts"), TEST_TYPE,
 * TEST_SCOPE. slack also needs SLACK_BOT_TOKEN, ALLURE_REPORT_URL, GITHUB_WORKFLOW and
 * REPORT_ENVIRONMENT (see getSlackChannel in slack-reporter.js).
 *
 * Expects the artifacts of _run-instance.yml, downloaded one folder per artifact:
 *   <ARTIFACTS_DIR>/results/allure-results-<instance>-<run_id>/allure-results.tar.gz
 *   <ARTIFACTS_DIR>/meta/report-meta-<instance>-<run_id>/{fe_version,be_version}
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const {
  config,
  getSlackChannel,
  collectTestOutcomes,
  getTestStatistics,
  buildTitle,
  getFormattedTimestamp,
} = require('./slack-reporter');

const INSTANCES = (process.env.INSTANCES || '').split(',').map(s => s.trim()).filter(Boolean);
const RUN_ID = process.env.GITHUB_RUN_ID || '';
const ARTIFACTS_DIR = process.env.ARTIFACTS_DIR || 'artifacts';
const WORK_DIR = 'release-summary-work';
const COMBINED_DIR = 'allure-results';

const md5 = value => crypto.createHash('md5').update(value).digest('hex');
const readMeta = (instance, name) => {
  try {
    return fs.readFileSync(path.join(ARTIFACTS_DIR, 'meta', `report-meta-${instance}-${RUN_ID}`, name), 'utf8').trim();
  } catch {
    return '';
  }
};
const instanceResultsDir = instance => path.join(WORK_DIR, instance, 'allure-results');

/**
 * The same test runs on every instance under the same name and IDs, and Allure would
 * show those as retries of one test. Each result gets instance-specific IDs and the
 * instance as its top-level suite, so the combined report keeps them apart.
 */
function tagResult(result, instance) {
  if (result.historyId) result.historyId = md5(`${result.historyId}:${instance}`);
  if (result.testCaseId) result.testCaseId = md5(`${result.testCaseId}:${instance}`);
  const labels = (result.labels || []).filter(l => l.name !== 'parentSuite');
  for (const label of labels) {
    if (label.name === '_fallbackTestCaseId') label.value = md5(`${label.value}:${instance}`);
  }
  labels.push({ name: 'parentSuite', value: instance });
  result.labels = labels;
  result.parameters = [...(result.parameters || []), { name: 'Instance', value: instance }];
  return result;
}

function merge() {
  fs.mkdirSync(COMBINED_DIR, { recursive: true });
  const feVersions = [];

  for (const instance of INSTANCES) {
    const archive = path.join(ARTIFACTS_DIR, 'results', `allure-results-${instance}-${RUN_ID}`, 'allure-results.tar.gz');
    const dest = path.join(WORK_DIR, instance);
    fs.mkdirSync(dest, { recursive: true });
    if (!fs.existsSync(archive) || fs.statSync(archive).size === 0) {
      console.log(`⚠️ ${instance}: no allure-results`);
      continue;
    }
    execFileSync('tar', ['-xzf', archive, '-C', dest]);

    const source = instanceResultsDir(instance);
    let results = 0;
    for (const file of fs.readdirSync(source)) {
      const from = path.join(source, file);
      const to = path.join(COMBINED_DIR, file);
      if (file.endsWith('-result.json')) {
        const result = JSON.parse(fs.readFileSync(from, 'utf8'));
        fs.writeFileSync(to, JSON.stringify(tagResult(result, instance)));
        results++;
      } else if (!fs.existsSync(to)) {
        // containers and attachments are named by UUID, so they never collide
        fs.copyFileSync(from, to);
      }
    }
    console.log(`✅ ${instance}: ${results} result files merged`);
    const fe = readMeta(instance, 'fe_version');
    if (fe) feVersions.push(fe);
  }

  // The combined report is stored under the FE version, like per-instance reports.
  const feVersion = feVersions[0] || '';
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `fe_version=${feVersion}\n`);
}

/** The one value all instances share, '' if none was fetched, null if they differ. */
function sharedValue(values) {
  const fetched = [...new Set(values.filter(Boolean))];
  if (fetched.length === 0) return '';
  return fetched.length === 1 && values.every(Boolean) ? fetched[0] : null;
}

function instanceRows() {
  return INSTANCES.map(instance => {
    const dir = instanceResultsDir(instance);
    const hasResults = fs.existsSync(dir);
    const outcomes = hasResults ? collectTestOutcomes(dir) : [];
    return {
      instance,
      stats: hasResults ? getTestStatistics(dir) : { total: 0, passed: 0, passedOnRetry: 0, failed: 0, skipped: 0 },
      outcomes,
      fe: readMeta(instance, 'fe_version'),
      be: readMeta(instance, 'be_version'),
    };
  });
}

function rowLine(row, width, showFe, showBe) {
  const { stats } = row;
  const emoji = stats.total === 0 ? '⚠️' : stats.failed > 0 ? '❌' : '✅';
  const parts = [];
  if (stats.total === 0) {
    parts.push('no results');
  } else {
    parts.push(`${stats.passed} passed`);
    if (stats.passedOnRetry) parts.push(`${stats.passedOnRetry} on retry`);
    if (stats.failed) parts.push(`${stats.failed} failed`);
    if (stats.skipped) parts.push(`${stats.skipped} skipped`);
  }
  if (showFe) parts.push(`FE ${row.fe ? `v${row.fe}` : 'unknown'}`);
  if (showBe) parts.push(`BE ${row.be ? `v${row.be}` : 'unknown'}`);
  return `${emoji} ${row.instance.padEnd(width)}  ${parts.join(' · ')}`;
}

function issueLines(rows) {
  const firstLine = (result, fallback) =>
    (result?.statusDetails?.message || fallback).split('\n')[0].slice(0, 150);
  const failed = [];
  const onRetry = [];
  for (const { instance, outcomes } of rows) {
    for (const o of outcomes) {
      if (o.outcome === 'failed') failed.push(`• ${instance} · ${o.name}\n  ❌ ${firstLine(o.final, 'Test failed')}`);
      if (o.outcome === 'passedOnRetry') {
        onRetry.push(`• ${instance} · ${o.name}\n  🔁 Passed on retry. First attempt: ${firstLine(o.firstFailure, 'failed')}`);
      }
    }
  }
  const max = config.testResults.maxFailedTestsToShow;
  const more = list => (list.length > max ? `\n…and ${list.length - max} more (see the report)` : '');
  const sections = [];
  if (failed.length) sections.push(`*Failed:*\n${failed.slice(0, max).join('\n')}${more(failed)}`);
  if (onRetry.length) sections.push(`*Passed on retry:*\n${onRetry.slice(0, max).join('\n')}${more(onRetry)}`);
  return sections.join('\n\n') || config.messages.noFailedTests;
}

async function slack() {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) {
    console.error('❌ SLACK_BOT_TOKEN is required');
    process.exit(1);
  }
  process.env.TZ = config.slack.timezone;

  const rows = instanceRows();
  const feShared = sharedValue(rows.map(r => r.fe));
  const beShared = sharedValue(rows.map(r => r.be));
  const title = buildTitle({
    testType: process.env.TEST_TYPE || 'UI',
    testScope: process.env.TEST_SCOPE || 'Release Check',
    where: `${rows.length} instances`,
    feVersion: feShared,
    beVersion: beShared,
  });

  const failedTests = rows.reduce((n, r) => n + r.stats.failed, 0);
  const failedInstances = rows.filter(r => r.stats.failed > 0).length;
  const missing = rows.filter(r => r.stats.total === 0).map(r => r.instance);
  let status;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (failedTests > 0) status = `❌ ${plural(failedTests, 'test')} failed on ${failedInstances} of ${plural(rows.length, 'instance')}`;
  else if (missing.length) status = `⚠️ No results from ${missing.join(', ')}`;
  else status = '✅ All instances passed';
  if (failedTests > 0 && missing.length) status += `\n⚠️ No results from ${missing.join(', ')}`;

  // Versions that differ between instances go on each row instead of the title.
  const width = Math.max(...rows.map(r => r.instance.length));
  const table = rows.map(r => rowLine(r, width, feShared === null, beShared === null)).join('\n');

  const reportUrl = process.env.ALLURE_REPORT_URL;
  const section = text => ({ type: 'section', text: { type: 'mrkdwn', text } });
  const blocks = [
    { ...config.slackBlocks.headerBlock, text: { ...config.slackBlocks.headerBlock.text, text: title } },
    section(`*Status*: ${status}\n *Execution Time*: ${getFormattedTimestamp()}`),
    section(`📊 *Instances*:\n\`\`\`${table}\`\`\``),
    config.slackBlocks.divider,
    section(`*Test Issues:*\n${issueLines(rows)}`),
    config.slackBlocks.divider,
  ];
  if (reportUrl) {
    blocks.push(section('📋 *View combined report (all instances):*'));
    blocks.push({
      ...config.slackBlocks.buttonBlock,
      elements: config.slackBlocks.buttonBlock.elements.map(e => ({ ...e, url: reportUrl })),
    });
  } else {
    blocks.push(section('⚠️ The combined Allure report could not be uploaded. See the workflow run.'));
  }
  blocks.push({
    ...config.slackBlocks.contextBlock,
    elements: [{ type: 'mrkdwn', text: `WizyEmm Automation | ${process.env.GITHUB_WORKFLOW || 'GitHub Actions'}` }],
  });

  const channel = getSlackChannel();
  console.log(`📤 Sending release summary "${title}" to channel: ${channel}`);
  const response = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel, text: title, blocks }),
  });
  const result = await response.json();
  if (!result.ok) {
    console.error('❌ Failed to send Slack message:', result.error);
    process.exit(1);
  }
  console.log('✅ Slack message sent successfully');
}

const command = process.argv[2];
if (!INSTANCES.length) {
  console.error('❌ INSTANCES is required (comma list)');
  process.exit(1);
}
if (command === 'merge') merge();
else if (command === 'slack') slack();
else {
  console.error('Usage: node scripts/release-summary.js <merge|slack>');
  process.exit(1);
}
