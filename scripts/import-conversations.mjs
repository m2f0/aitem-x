/**
 * import-conversations.mjs
 * Imports conversation history from .memory/conversations/ into the Memory Vault.
 *
 * Run: node scripts/import-conversations.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONV_DIR = path.join(ROOT, '.memory', 'conversations');
const VAULT_URL = 'http://localhost:3000/api/memory/vault';
const AGENTS = ['bmad-master', 'dev', 'game-designer', 'pm', 'tech-writer'];
const SESSION_GAP_MS = 15 * 60 * 1000; // 15 minutes
const MIN_MESSAGES = 4;
const MIN_CHAR_LENGTH = 30;
const REQUEST_DELAY_MS = 50;

// Decision keywords (EN + PT)
const DECISION_KEYWORDS = [
  'decidimos', 'decided', 'vamos usar', 'escolhemos', 'escolhi',
  'architecture', 'we\'ll use', 'vamos implementar', 'optamos',
  'a decisão', 'the decision', 'going with', 'vamos adotar',
  'escolhemos usar', 'usaremos', 'adotamos'
];

// Lesson keywords (EN + PT)
const LESSON_KEYWORDS = [
  'aprendi', 'learned', 'issue was', 'problema era', 'fix:',
  'solução:', 'solution:', 'the problem', 'o problema', 'descobri',
  'discovered', 'realized', 'percebi', 'importante notar',
  'important to note', 'lição:', 'lesson:', 'bug was', 'o bug era',
  'turns out', 'acabou que', 'na verdade'
];

// Tag extraction: extract likely topic tags from text
function extractTags(text) {
  const tags = new Set();
  const lower = text.toLowerCase();

  const topicPatterns = [
    [/party.?mode/i, 'party-mode'],
    [/easter.?egg/i, 'easter-eggs'],
    [/game.?design/i, 'game-design'],
    [/pixel.?art/i, 'pixel-art'],
    [/typescript|ts-node|tsx/i, 'typescript'],
    [/react|nextjs|next\.js/i, 'react'],
    [/memory.?vault|vault/i, 'memory-vault'],
    [/conversation|chat/i, 'conversation'],
    [/agent|agente/i, 'agents'],
    [/sprint/i, 'sprint'],
    [/quest.?log/i, 'quest-log'],
    [/sound|sfx|soundtrack/i, 'sound'],
    [/day.?night|ciclo/i, 'day-night-cycle'],
    [/room.?transition|transition/i, 'transitions'],
    [/modelbar|model.?bar/i, 'model-bar'],
    [/layout|component/i, 'components'],
    [/api|endpoint/i, 'api'],
    [/css|style/i, 'styling'],
    [/keyboard|navigation/i, 'keyboard-nav'],
    [/documentation|docs/i, 'documentation'],
    [/architecture/i, 'architecture'],
    [/dashboard/i, 'dashboard'],
    [/performance/i, 'performance'],
    [/bug|erro|error/i, 'bug-fix'],
    [/deploy|build/i, 'deployment'],
    [/filter/i, 'filters'],
  ];

  for (const [regex, tag] of topicPatterns) {
    if (regex.test(lower)) tags.add(tag);
  }

  return Array.from(tags).slice(0, 8);
}

// Check if message contains decision signals
function isDecision(text) {
  const lower = text.toLowerCase();
  return DECISION_KEYWORDS.some(kw => lower.includes(kw));
}

// Check if message contains lesson signals
function isLesson(text) {
  const lower = text.toLowerCase();
  return LESSON_KEYWORDS.some(kw => lower.includes(kw));
}

// Sleep helper
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// POST to vault
async function postToVault(payload) {
  const res = await fetch(VAULT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  return res.json();
}

// Truncate text to given length with ellipsis
function truncate(text, maxLen = 500) {
  if (!text) return '';
  text = text.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? text.slice(0, maxLen - 3) + '...' : text;
}

// Parse timestamp from filename like agent_2026-03-16T16-49-33-355Z.json
function parseTimestampFromFilename(filename) {
  // Replace dashes back to colons/dots for the time portion
  const match = filename.match(/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d+Z)\.json$/);
  if (!match) return null;
  const raw = match[1];
  // Format: 2026-03-16T16-49-33-355Z => 2026-03-16T16:49:33.355Z
  const iso = raw.replace(/T(\d{2})-(\d{2})-(\d{2})-(\d+)Z/, 'T$1:$2:$3.$4Z');
  return new Date(iso);
}

async function processAgent(agentId) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Processing agent: ${agentId}`);
  console.log('='.repeat(60));

  // Read all files for this agent
  const allFiles = fs.readdirSync(CONV_DIR)
    .filter(f => f.startsWith(agentId + '_') && f.endsWith('.json'));

  console.log(`  Found ${allFiles.length} files`);

  // Parse files with timestamps and message counts
  const parsed = [];
  for (const filename of allFiles) {
    const filepath = path.join(CONV_DIR, filename);
    try {
      const raw = fs.readFileSync(filepath, 'utf8');
      const data = JSON.parse(raw);
      const ts = parseTimestampFromFilename(filename) || new Date(data.savedAt);
      const messages = (data.messages || []).filter(
        m => m.text && m.text.trim().length > 0
      );
      parsed.push({ filename, filepath, ts, messages, savedAt: data.savedAt });
    } catch (e) {
      console.warn(`  Warning: Could not parse ${filename}: ${e.message}`);
    }
  }

  // Sort by timestamp
  parsed.sort((a, b) => a.ts - b.ts);

  // Group into sessions by 15-min gap
  const sessions = [];
  let currentSession = [];

  for (const file of parsed) {
    if (currentSession.length === 0) {
      currentSession.push(file);
    } else {
      const last = currentSession[currentSession.length - 1];
      const gap = file.ts - last.ts;
      if (gap <= SESSION_GAP_MS) {
        currentSession.push(file);
      } else {
        sessions.push(currentSession);
        currentSession = [file];
      }
    }
  }
  if (currentSession.length > 0) sessions.push(currentSession);

  console.log(`  Grouped into ${sessions.length} sessions`);

  // Stats
  let handoffsCreated = 0;
  let decisionsCreated = 0;
  let lessonsCreated = 0;
  let sessionsSkipped = 0;

  for (let i = 0; i < sessions.length; i++) {
    const session = sessions[i];

    // Pick the file with the most messages (final snapshot)
    const best = session.reduce((a, b) =>
      b.messages.length > a.messages.length ? b : a
    );

    const messages = best.messages;
    const substantialMsgs = messages.filter(
      m => m.text && m.text.trim().length >= MIN_CHAR_LENGTH
    );

    // Skip trivial sessions
    if (messages.length < MIN_MESSAGES || substantialMsgs.length < 2) {
      sessionsSkipped++;
      continue;
    }

    const sessionDate = best.ts.toISOString();
    const allText = messages.map(m => m.text || '').join('\n');

    // Build handoff summary
    const firstUserMsg = messages.find(m => m.role === 'user' && m.text && m.text.trim().length > MIN_CHAR_LENGTH);
    const agentMsgs = messages.filter(m => m.role === 'agent' && m.text && m.text.trim().length > MIN_CHAR_LENGTH);
    const lastAgentMsg = agentMsgs[agentMsgs.length - 1];

    const sessionStart = session[0].ts.toISOString().slice(0, 16);
    const sessionEnd = session[session.length - 1].ts.toISOString().slice(0, 16);
    const msgCount = messages.length;
    const tags = extractTags(allText);

    let handoffContent = `## Session ${sessionStart} — ${sessionEnd}\n\n`;
    handoffContent += `**Messages:** ${msgCount} | **Files in session:** ${session.length}\n\n`;

    if (firstUserMsg) {
      handoffContent += `**User started with:** ${truncate(firstUserMsg.text, 300)}\n\n`;
    }
    if (lastAgentMsg) {
      handoffContent += `**Last agent response:** ${truncate(lastAgentMsg.text, 400)}\n\n`;
    }

    // Add mid-session highlights (look for task completions, summaries)
    const summaryMsgs = agentMsgs.filter(m => {
      const t = m.text.toLowerCase();
      return t.includes('resumo') || t.includes('summary') || t.includes('concluí') ||
        t.includes('completed') || t.includes('implementado') || t.includes('implemented');
    });
    if (summaryMsgs.length > 0) {
      handoffContent += `**Key outcomes:** ${truncate(summaryMsgs[summaryMsgs.length - 1].text, 400)}\n`;
    }

    // POST handoff entry
    try {
      await postToVault({
        agentId,
        category: 'handoffs',
        content: handoffContent,
        tags,
      });
      handoffsCreated++;
      await sleep(REQUEST_DELAY_MS);
    } catch (e) {
      console.error(`  Error posting handoff for session ${sessionStart}: ${e.message}`);
    }

    // Extract decisions
    const decisionMsgs = messages.filter(
      m => m.text && m.text.trim().length > MIN_CHAR_LENGTH && isDecision(m.text)
    );
    for (const msg of decisionMsgs) {
      // Find the sentence(s) containing the decision keyword
      const sentences = msg.text.split(/[.!?\n]/).filter(s => isDecision(s) && s.trim().length > 20);
      if (sentences.length === 0) continue;

      const decisionContent = `## Decision from session ${sessionStart}\n\n` +
        `**Context:** ${truncate(msg.text, 600)}\n\n` +
        `**Key points:**\n${sentences.slice(0, 3).map(s => '- ' + s.trim()).join('\n')}`;

      try {
        await postToVault({
          agentId,
          category: 'decisions',
          content: decisionContent,
          tags: [...tags, 'auto-extracted'],
        });
        decisionsCreated++;
        await sleep(REQUEST_DELAY_MS);
      } catch (e) {
        console.error(`  Error posting decision: ${e.message}`);
      }
    }

    // Extract lessons
    const lessonMsgs = messages.filter(
      m => m.text && m.text.trim().length > MIN_CHAR_LENGTH && isLesson(m.text)
    );
    for (const msg of lessonMsgs) {
      const sentences = msg.text.split(/[.!?\n]/).filter(s => isLesson(s) && s.trim().length > 20);
      if (sentences.length === 0) continue;

      const lessonContent = `## Lesson from session ${sessionStart}\n\n` +
        `**Context:** ${truncate(msg.text, 600)}\n\n` +
        `**Key insights:**\n${sentences.slice(0, 3).map(s => '- ' + s.trim()).join('\n')}`;

      try {
        await postToVault({
          agentId,
          category: 'lessons',
          content: lessonContent,
          tags: [...tags, 'auto-extracted'],
        });
        lessonsCreated++;
        await sleep(REQUEST_DELAY_MS);
      } catch (e) {
        console.error(`  Error posting lesson: ${e.message}`);
      }
    }

    if ((i + 1) % 10 === 0) {
      process.stdout.write(`  Progress: ${i + 1}/${sessions.length} sessions processed\r`);
    }
  }

  console.log(`\n  Sessions: ${sessions.length} total, ${sessionsSkipped} skipped (trivial)`);
  console.log(`  Created: ${handoffsCreated} handoffs, ${decisionsCreated} decisions, ${lessonsCreated} lessons`);

  return { handoffsCreated, decisionsCreated, lessonsCreated, sessionsSkipped, totalSessions: sessions.length };
}

// Import _project.md as a `projects` entry for each agent
async function importProjectMemory() {
  const projectFile = path.join(ROOT, '.memory', '_project.md');
  if (!fs.existsSync(projectFile)) {
    console.log('  _project.md not found, skipping project memory import.');
    return;
  }

  const raw = fs.readFileSync(projectFile, 'utf8').trim();
  if (raw.length < 50) {
    console.log('  _project.md is empty or too short, skipping.');
    return;
  }

  const tags = extractTags(raw);
  let imported = 0;

  for (const agent of AGENTS) {
    // Check if a projects entry already exists to avoid duplicates
    try {
      const res = await fetch(`${VAULT_URL}?agentId=${agent}&category=projects`);
      const data = await res.json();
      if (data.entries && data.entries.length > 0) {
        console.log(`  ${agent}: projects entry already exists, skipping.`);
        continue;
      }
    } catch {
      // if read fails, proceed to create
    }

    const content = `## Project Context: AITeam\n\n${raw}`;
    try {
      await postToVault({ agentId: agent, category: 'projects', content, tags });
      imported++;
      await sleep(REQUEST_DELAY_MS);
    } catch (e) {
      console.error(`  Error posting project memory for ${agent}: ${e.message}`);
    }
  }

  console.log(`  Imported project memory for ${imported} agents.`);
}

async function main() {
  console.log('Memory Vault Import Script');
  console.log('==========================');
  console.log(`Conversations dir: ${CONV_DIR}`);
  console.log(`Vault URL: ${VAULT_URL}`);

  // Check conversations dir exists
  if (!fs.existsSync(CONV_DIR)) {
    console.error(`ERROR: Conversations directory not found: ${CONV_DIR}`);
    process.exit(1);
  }

  // Check vault is reachable
  try {
    const res = await fetch(`${VAULT_URL}?agentId=bmad-master&counts=true`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    console.log('Vault API: reachable');
  } catch (e) {
    console.error(`ERROR: Vault API unreachable: ${e.message}`);
    process.exit(1);
  }

  // Check existing entries (skip agents that already have substantial entries)
  console.log('\nChecking existing vault entries...');
  const existingCounts = {};
  for (const agent of AGENTS) {
    const res = await fetch(`${VAULT_URL}?agentId=${agent}&counts=true`);
    const data = await res.json();
    existingCounts[agent] = data.counts || {};
    const total = Object.values(data.counts || {}).reduce((a, b) => a + b, 0);
    console.log(`  ${agent}: ${total} total entries (${JSON.stringify(data.counts)})`);
  }

  // Warn about agents with test data (bmad-master has our test entry)
  console.log('\nNote: bmad-master has 1 test handoff entry from setup. Will add real sessions on top.');

  // Import project memory (_project.md → projects category)
  console.log('\nImporting project memory...');
  await importProjectMemory();

  const totals = {};
  for (const agent of AGENTS) {
    totals[agent] = await processAgent(agent);
  }

  // Final summary
  console.log('\n' + '='.repeat(60));
  console.log('IMPORT COMPLETE — Summary');
  console.log('='.repeat(60));
  console.log('\nAgent               | Handoffs | Decisions | Lessons | Skipped | Sessions');
  console.log('-'.repeat(75));
  for (const [agent, stats] of Object.entries(totals)) {
    const name = agent.padEnd(20);
    console.log(`${name}| ${String(stats.handoffsCreated).padEnd(9)}| ${String(stats.decisionsCreated).padEnd(10)}| ${String(stats.lessonsCreated).padEnd(8)}| ${String(stats.sessionsSkipped).padEnd(8)} | ${stats.totalSessions}`);
  }

  // Verify final counts from API
  console.log('\nFinal vault counts (from API):');
  for (const agent of AGENTS) {
    const res = await fetch(`${VAULT_URL}?agentId=${agent}&counts=true`);
    const data = await res.json();
    console.log(`  ${agent}: ${JSON.stringify(data.counts)}`);
  }
}

main().catch(e => {
  console.error('Fatal error:', e);
  process.exit(1);
});
