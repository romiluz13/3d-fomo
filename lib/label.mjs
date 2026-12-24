const text = (v) => typeof v === 'string' && v.trim() !== '';

export const isComboFolder = (v) => text(v) && /^combos\/[^/]/.test(v) && !v.split('/').includes('..');

export function labelOf(entry) {
  const { tested, recipe, tools, also, tools_link } = entry;
  if (tested && isComboFolder(tested.folder) && text(tested.date) && text(tested.machine)) return 'tested';
  if (recipe && text(recipe.link) && text(recipe.opened) && text(recipe.note)) return 'shared';
  if (recipe && text(recipe.link) && text(recipe.quote)) return 'claimed';
  if ((tools?.length || also?.length) && text(tools_link)) return 'tools';
  return 'mystery';
}
