import { readData } from './files.mjs';
import { labelOf } from './label.mjs';
import { validate, validateByCode, validateChecks, validateEasy, validateFreeParts, validateMeasured, validateNews, validateRan, validateSaid } from './validate.mjs';

const line = (tools, field) => tools.filter((t) => t[field]).map((t) => ({ id: t.id, name: t.name, line: t[field] }));

export function loadWall(root) {
  const entries = readData(root, 'entries');
  const tools = readData(root, 'tools');
  const checks = readData(root, 'recipe-checks', {});
  const took = readData(root, 'took', {});
  const parts = readData(root, 'parts', {});
  const ran = readData(root, 'ran', {});
  const byCode = readData(root, 'by-code', {});
  const easy = readData(root, 'easy', {});
  const measured = readData(root, 'measured', {});
  const problems = [...validate(entries, tools, { root }), ...validateChecks(checks, entries), ...validateSaid('took', took, entries), ...validateSaid('parts', parts, entries), ...validateByCode(byCode, entries), ...validateEasy(easy, checks), ...validateFreeParts(readData(root, 'free-parts', [])), ...validateNews(readData(root, 'new', [])), ...validateRan(ran, entries, { root }), ...validateMeasured(measured, entries)];
  if (problems.length) throw new Error(`the wall has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  const byId = new Map(tools.map((t) => [t.id, t]));
  return entries.filter((entry) => !entry.hidden && !entry.gone).map((stored) => {
    const check = checks[stored.id];
    const entry = check ? { ...stored, recipe: { quote: stored.recipe?.quote ?? null, ...check } } : stored;
    const used = entry.tools.map((id) => byId.get(id));
    return {
      ...entry,
      ...(took[stored.id] && { took: took[stored.id] }),
      ...(parts[stored.id] && { parts: parts[stored.id] }),
      ...(ran[stored.id] && { ran: ran[stored.id] }),
      ...(byCode[stored.id] && { byCode: true }),
      ...(easy[stored.id] && { easy: easy[stored.id] }),
      ...(measured[stored.id] && { measured: measured[stored.id] }),
      label: labelOf(entry),
      tools: used,
      needs: {
        installs: line(used, 'install'),
        paid: used.filter((t) => t.free === 'no' || t.free === 'limits').map(({ id, name, free, cost }) => ({ id, name, free, cost })),
        hardware: line(used, 'needs'),
      },
    };
  });
}
