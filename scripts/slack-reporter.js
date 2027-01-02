#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Slack Reporter Script
 * Generates and sends test results to Slack using JSON configuration
 */

// Load configuration
const configPath = path.join(__dirname, '..', 'config', 'slack-report-config.json');
let config;

try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (error) {
  console.error('❌ Failed to load Slack report configuration:', error.message);
  process.exit(1);
}

/**
 * Calculate percentage with proper rounding
 */
function calculatePercentage(value, total) {
  if (total === 0) return 0;
  return Math.round((value / total) * 100);
}

/**
 * Format duration in a human-readable way
 */
function formatDuration(milliseconds) {
  if (!milliseconds || milliseconds === 0) return 'N/A';
  
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * Reads allure-results and groups the attempts of each test.
 * Playwright writes one result file per attempt, so a test that failed and then
 * passed on retry has two files. Like the Allure report, the last attempt decides
 * the test's result; earlier failures make it "passed on retry".
 */
function collectTestOutcomes(resultsPath = config.testResults.allureResultsPath) {
  const outcomes = [];
  if (!fs.existsSync(resultsPath)) return outcomes;

  const attemptsByTest = new Map();
  for (const file of fs.readdirSync(resultsPath).filter(f => f.endsWith('-result.json'))) {
    try {
      const content = JSON.parse(fs.readFileSync(path.join(resultsPath, file), 'utf8'));
      const key = content.historyId || content.fullName || content.name || file;
      if (!attemptsByTest.has(key)) attemptsByTest.set(key, []);
      attemptsByTest.get(key).push(content);
    } catch (parseError) {
      console.warn(`⚠️ Could not parse ${file}: ${parseError.message}`);
    }
  }

  for (const attempts of attemptsByTest.values()) {
    attempts.sort((x, y) => (x.start || 0) - (y.start || 0));
    const final = attempts[attempts.length - 1];
    const firstFailure = attempts.find(r => r.status === 'failed' || r.status === 'broken');
    let outcome;
    if (final.status === 'passed') outcome = firstFailure ? 'passedOnRetry' : 'passed';
    else if (final.status === 'skipped') outcome = 'skipped';
    else outcome = 'failed'; // failed (check failed) or broken (error/timeout) after all retries
    outcomes.push({ name: final.name || 'Unknown Test', outcome, final, firstFailure, attempts: attempts.length });
  }
  console.log(`📂 Found ${outcomes.length} tests (${attemptsByTest.size ? [...attemptsByTest.values()].flat().length : 0} attempt files)`);
  return outcomes;
}

/**
 * Test counts per final result. passed includes tests that passed on retry;
 * passedOnRetry says how many of them needed a retry.
 */
function getTestStatistics(resultsPath) {
  const stats = { total: 0, passed: 0, passedOnRetry: 0, failed: 0, skipped: 0 };
  try {
    for (const { outcome } of collectTestOutcomes(resultsPath)) {
      stats.total++;
      if (outcome === 'passed') stats.passed++;
      else if (outcome === 'passedOnRetry') { stats.passed++; stats.passedOnRetry++; }
      else if (outcome === 'failed') stats.failed++;
      else if (outcome === 'skipped') stats.skipped++;
    }
  } catch (error) {
    console.warn("⚠️ Could not read test statistics:", error.message);
  }
  return stats;
}

/**
 * Get performance metrics from test results
 */
async function getPerformanceMetrics() {
  let totalDuration = 0;
  let testCount = 0;
  let avgDuration = 'N/A';
  let suiteDuration = 'N/A';

  try {
    // Try to get duration from Allure results
    if (fs.existsSync(config.testResults.allureResultsPath)) {
      const allureFiles = fs.readdirSync(config.testResults.allureResultsPath)
        .filter(file => file.endsWith('-result.json'));
      
      for (const file of allureFiles) {
        const filePath = path.join(config.testResults.allureResultsPath, file);
        const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        
        if (content.stop && content.start) {
          const testDuration = content.stop - content.start;
          totalDuration += testDuration;
          testCount++;
        }
      }
      
      if (testCount > 0) {
        avgDuration = formatDuration(totalDuration / testCount);
        suiteDuration = formatDuration(totalDuration);
      }
    }
  } catch (error) {
    console.warn("⚠️ Could not calculate performance metrics:", error.message);
  }

  return { avgDuration, suiteDuration };
}

/**
 * Short run name for the Slack title: the picked test scope, shortened where it is long.
 */
function runLabel(testScope) {
  const labels = { 'Login Tests Only': 'Login' };
  return labels[testScope] || testScope || 'Tests';
}

/**
 * Slack title: <type> · <run> · <where> · <versions>, e.g.
 * "UI · Release Check · prod-au · FE v2.73.2 · BE v4.76.2". A version that could
 * not be fetched shows as "unknown"; pass null to leave it out (e.g. no FE for API tests).
 */
function buildTitle({ testType, testScope, where, feVersion, beVersion }) {
  const version = (name, value) => (value === null ? null : `${name} ${value ? `v${value}` : 'unknown'}`);
  return [testType || 'UI', runLabel(testScope), where, version('FE', feVersion), version('BE', beVersion)]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Replace template placeholders in a string
 */
function replacePlaceholders(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    // Use hasOwnProperty to check if key exists, allowing empty strings
    return values.hasOwnProperty(key) ? values[key] : match;
  });
}

/**
 * Get formatted timestamp based on configuration
 */
function getFormattedTimestamp() {
  return new Date().toLocaleString('en-US', { 
    timeZone: config.slack.timezone,
    year: 'numeric',
    month: '2-digit', 
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  });
}

// Determine which channel to use.
// Preferred (V3): REPORT_ENVIRONMENT from _run-instance.yml, which is 'production'
// for any run from main and 'staging' for any other branch, whatever the instance.
// Fallback (legacy v2, no REPORT_ENVIRONMENT): route by git branch as before.
function getSlackChannel() {
  const reportEnv = (process.env.REPORT_ENVIRONMENT || '').toLowerCase();
  if (reportEnv === 'production') {
    console.log('🚀 Run is from main - using production channel');
    return config.slack.channel; // Production channel from config
  }
  if (reportEnv === 'staging') {
    console.log('🔄 Run is not from main - using staging channel');
    return 'C0AA2U56LKT'; // Staging channel
  }

  // Legacy fallback: branch-based routing (v2 does not set REPORT_ENVIRONMENT)
  const branchRef = process.env.GITHUB_REF || '';
  if (branchRef.includes('development')) {
    console.log('🔄 Detected development branch - using staging channel');
    return 'C0AA2U56LKT'; // Staging channel
  } else {
    console.log('🚀 Using production channel');
    return config.slack.channel; // Production channel from config
  }
}

async function sendSlackReport() {
  try {
    // Set timezone from config
    process.env.TZ = config.slack.timezone;
    
    // Get environment variables
    const SLACK_BOT_TOKEN = process.env.SLACK_BOT_TOKEN;
    const GITHUB_WORKFLOW = process.env.GITHUB_WORKFLOW || 'GitHub Actions';
    const GITHUB_REF = process.env.GITHUB_REF || '';
    const GITHUB_HEAD_REF = process.env.GITHUB_HEAD_REF || '';
    const ALLURE_REPORT_URL = process.env.ALLURE_REPORT_URL;
    const ALLURE_VERSION = process.env.ALLURE_VERSION || 'Unknown';
    const INSTANCE = process.env.INSTANCE || '';
    const BE_VERSION = process.env.BE_VERSION || '';
    const FE_VERSION = process.env.FE_VERSION || '';
    const TEST_TYPE = process.env.TEST_TYPE || 'UI';
    const TEST_SCOPE = process.env.TEST_SCOPE || '';
    
    if (!ALLURE_REPORT_URL) {
      console.error('❌ ALLURE_REPORT_URL is required');
      process.exit(1);
    }
    
    console.log(`📊 Allure Report: ${ALLURE_VERSION}`);
    
    if (!SLACK_BOT_TOKEN) {
      console.error('❌ SLACK_BOT_TOKEN is required');
      process.exit(1);
    }

    const targetChannel = getSlackChannel();

    const reportHeader = buildTitle({
      testType: TEST_TYPE,
      testScope: TEST_SCOPE,
      where: INSTANCE || 'unknown instance',
      feVersion: FE_VERSION,
      beVersion: BE_VERSION,
    });

    // Get test statistics from Allure v3 results
    const testStats = getTestStatistics();
    const totalTests = testStats.total;
    const passedTests = testStats.passed;
    const flakyTests = testStats.passedOnRetry; // passed, but only after a retry
    const failedTests = testStats.failed;
    const skippedTests = testStats.skipped;
    
    // Debug: Log test counts
    console.log(`📊 Test Summary: Total=${totalTests}, Passed=${passedTests} (${flakyTests} on retry), Failed=${failedTests}, Skipped=${skippedTests}`);
    
    // Calculate percentages
    const passedPercent = calculatePercentage(passedTests, totalTests);
    const failedPercent = calculatePercentage(failedTests, totalTests);
    const flakyPercent = calculatePercentage(flakyTests, totalTests);
    const skippedPercent = calculatePercentage(skippedTests, totalTests);
    
    // Get performance metrics
    const performanceMetrics = await getPerformanceMetrics();
    
    // Determine status using config
    let statusText;
    if (failedTests > 0) {
      statusText = replacePlaceholders(config.messages.statusMessages.hasFailed, { count: failedTests });
    } else if (flakyTests > 0) {
      statusText = replacePlaceholders(config.messages.statusMessages.hasFlaky, { count: flakyTests });
    } else {
      statusText = config.messages.statusMessages.allPassed;
    }

    // Get failed and flaky test details
    let issueDetails = await getFailedAndFlakyTestDetails();
    
    // Override with success message only if there are no failed or flaky tests
    if (failedTests === 0 && flakyTests === 0) {
      issueDetails = config.messages.noFailedTests;
    }

    // Create Slack payload using config blocks
    const slackPayload = {
      channel: targetChannel,
      blocks: [
        // Header block
        {
          ...config.slackBlocks.headerBlock,
          text: {
            ...config.slackBlocks.headerBlock.text,
            text: reportHeader
          }
        },
        // Status block
        {
          ...config.slackBlocks.statusBlock,
          text: {
            ...config.slackBlocks.statusBlock.text,
            text: replacePlaceholders(config.slackBlocks.statusBlock.text.text, {
              status: statusText,
              executionTime: getFormattedTimestamp()
            })
          }
        },
        // Summary block
        {
          ...config.slackBlocks.summaryBlock,
          text: {
            ...config.slackBlocks.summaryBlock.text,
            text: replacePlaceholders(config.slackBlocks.summaryBlock.text.text, {
              passed: passedTests || 0,
              passedPercentDisplay: passedTests > 0 ? ` (${passedPercent}%)` : "",
              failed: failedTests > 0 ? failedTests : "None",
              failedPercentDisplay: failedTests > 0 ? ` (${failedPercent}%)` : "",
              flaky: flakyTests > 0 ? flakyTests : "None",
              flakyPercentDisplay: flakyTests > 0 ? ` (${flakyPercent}%)` : "",
              skipped: skippedTests > 0 ? skippedTests : "None",
              skippedPercentDisplay: skippedTests > 0 ? ` (${skippedPercent}%)` : ""
            })
          }
        },
        // Performance block
        {
          ...config.slackBlocks.performanceBlock,
          text: {
            ...config.slackBlocks.performanceBlock.text,
            text: replacePlaceholders(config.slackBlocks.performanceBlock.text.text, {
              avgDuration: performanceMetrics.avgDuration,
              suiteDuration: performanceMetrics.suiteDuration
            })
          }
        },
        // Divider
        config.slackBlocks.divider,
        // Issues block
        {
          ...config.slackBlocks.issuesBlock,
          text: {
            ...config.slackBlocks.issuesBlock.text,
            text: replacePlaceholders(config.slackBlocks.issuesBlock.text.text, { details: issueDetails })
          }
        },
        // Divider
        config.slackBlocks.divider,
        // Report link block
        config.slackBlocks.reportLinkBlock,
        // Button block
        {
          ...config.slackBlocks.buttonBlock,
          elements: config.slackBlocks.buttonBlock.elements.map(element => ({
            ...element,
            url: ALLURE_REPORT_URL
          }))
        },
        // Context block
        {
          ...config.slackBlocks.contextBlock,
          elements: config.slackBlocks.contextBlock.elements.map(element => ({
            ...element,
            text: replacePlaceholders(element.text, { workflow: GITHUB_WORKFLOW })
          }))
        }
      ]
    };

    // Send to Slack
    console.log(`📤 Sending Slack report to channel: ${targetChannel}`);
    console.log("📄 Payload preview:");
    console.log(JSON.stringify({
      channel: slackPayload.channel,
      headerText: slackPayload.blocks[0].text.text,
      totalBlocks: slackPayload.blocks.length
    }, null, 2));

    const response = await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SLACK_BOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(slackPayload)
    });

    const result = await response.json();
    
    if (result.ok) {
      console.log("✅ Slack message sent successfully");
    } else {
      console.error("❌ Failed to send Slack message:", result.error);
      process.exit(1);
    }

  } catch (error) {
    console.error("💥 Error sending Slack report:", error.message);
    process.exit(1);
  }
}

async function getFailedAndFlakyTestDetails() {
  let issueDetails = "";

  try {
    // First, list issues from the Allure results, one entry per test (not per attempt)
    const outcomes = collectTestOutcomes();
    if (outcomes.length > 0) {
      const firstLine = (result, fallback) =>
        (result?.statusDetails?.message || fallback).split('\n')[0];
      const failed = outcomes
        .filter(o => o.outcome === 'failed')
        .map(o => `• ${o.name}\n  ❌ ${firstLine(o.final, 'Test failed')}`);
      const passedOnRetry = outcomes
        .filter(o => o.outcome === 'passedOnRetry')
        .map(o => `• ${o.name}\n  🔁 Passed on retry. First attempt: ${firstLine(o.firstFailure, 'failed')}`);

      const max = config.testResults.maxFailedTestsToShow;
      const sections = [];
      if (failed.length) sections.push(`*Failed:*\n${failed.slice(0, max).join('\n')}`);
      if (passedOnRetry.length) sections.push(`*Passed on retry:*\n${passedOnRetry.slice(0, max).join('\n')}`);
      issueDetails = sections.join('\n\n');
    }

    // Fallback: check JSON reporter file
    if (!issueDetails && fs.existsSync(config.testResults.testResultsPath)) {
      const jsonReporterPath = path.join(config.testResults.testResultsPath, config.testResults.jsonReporterFile);
      if (fs.existsSync(jsonReporterPath)) {
        const content = JSON.parse(fs.readFileSync(jsonReporterPath, 'utf8'));
        
        // Try to extract failed test details from JSON reporter format
        if (content.suites && Array.isArray(content.suites)) {
          const failedTests = [];
          const flakyTests = [];
          
          for (const suite of content.suites) {
            if (suite.specs && Array.isArray(suite.specs)) {
              for (const spec of suite.specs) {
                if (spec.tests && Array.isArray(spec.tests)) {
                  for (const test of spec.tests) {
                    if (test.results && test.results.some(result => result.status === 'failed')) {
                      const failedResult = test.results.find(result => result.status === 'failed');
                      const errorMessage = failedResult.error?.message || 'Test failed';
                      const firstLine = errorMessage.split('\n')[0];
                      failedTests.push(`• ${test.title}\n  ❌ ${firstLine}`);
                    } else if (test.results && test.results.some(result => result.status === 'flaky')) {
                      const flakyResult = test.results.find(result => result.status === 'flaky');
                      const errorMessage = flakyResult.error?.message || 'Test is flaky';
                      const firstLine = errorMessage.split('\n')[0];
                      flakyTests.push(`• ${test.title}\n  ⚠️ ${firstLine}`);
                    }
                  }
                }
              }
            }
          }
          
          const allIssues = [...failedTests, ...flakyTests];
          const uniqueIssues = [...new Set(allIssues)].slice(0, config.testResults.maxFailedTestsToShow);
          issueDetails = uniqueIssues.join('\n');
        }
      }
    }

    // Fallback: check for .last-run.json format
    if (!issueDetails && fs.existsSync(config.testResults.testResultsPath)) {
      const testFiles = fs.readdirSync(config.testResults.testResultsPath)
        .filter(file => file.endsWith('.json'));
      
      for (const file of testFiles) {
        const filePath = path.join(config.testResults.testResultsPath, file);
        const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        
        // Handle .last-run.json format
        if (content.failedTests && Array.isArray(content.failedTests)) {
          const failedCount = content.failedTests.length;
          if (failedCount > 0) {
            const maxToShow = Math.min(5, config.testResults.maxFailedTestsToShow);
            issueDetails = content.failedTests
              .slice(0, maxToShow)
              .map(id => `• ❌ Test failed (ID: ${id.substring(0, 8)}...)`)
              .join('\n');
            
            if (failedCount > maxToShow) {
              issueDetails += `\n• ... and ${failedCount - maxToShow} more failed tests`;
            }
          }
          break;
        }
      }
    }

  } catch (error) {
    console.warn("⚠️ Could not parse test results:", error.message);
  }

  return issueDetails || config.messages.noDetailedInfo;
}

// Add fetch polyfill for Node.js environments that don't have it
if (typeof fetch === 'undefined') {
  const { fetch } = require('node-fetch');
  global.fetch = fetch;
}

module.exports = { config, getSlackChannel, collectTestOutcomes, getTestStatistics, buildTitle, formatDuration, getFormattedTimestamp };

// Send the report only when run directly (the release summary requires this file for its helpers)
if (require.main === module) {
  sendSlackReport();
}
