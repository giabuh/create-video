// PreToolUse hook of research turns (see claudeProvider.ts). The Claude CLI runs some read-only shell commands
// (cat, ls, head) without asking the permission callback, so this hook refuses every Bash command outside the research
// policy before that happens. Commands it lets through still reach the callback. argv[2] is the turn's scope as JSON.
import {RESEARCH_DENIED, researchCommand, type ResearchScope} from './provider.ts';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
  let allowed = false;
  try {
    const scope = JSON.parse(process.argv[2] ?? '') as ResearchScope;
    const call = JSON.parse(input);
    allowed = typeof scope?.slug === 'string' && Array.isArray(scope.files) && scope.files.every(f => typeof f === 'string') &&
      call?.tool_name === 'Bash' && researchCommand(call?.tool_input?.command, {slug: scope.slug, files: scope.files});
  } catch { /* unreadable input or scope is refused */ }
  if (!allowed) {
    process.stdout.write(JSON.stringify({hookSpecificOutput: {hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: RESEARCH_DENIED}}));
  }
});
