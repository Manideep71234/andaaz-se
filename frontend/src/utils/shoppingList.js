const CATEGORY_KEYWORDS = {
  produce: [
    'carrot', 'gajar', 'garlic', 'lehsun', 'ginger', 'adrak', 'onion', 'pyaz',
    'tomato', 'tamatar', 'potato', 'aloo', 'coriander', 'dhaniya', 'spinach', 'palak',
    'lemon', 'nimbu', 'peas', 'matar', 'cauliflower', 'gobhi', 'green chilli', 'hari mirch',
  ],
  dairy: [
    'ghee', 'milk', 'doodh', 'khoya', 'mawa', 'paneer', 'butter', 'makkhan',
    'curd', 'dahi', 'yogurt', 'cream', 'malai', 'cheese',
  ],
  spices: [
    'cardamom', 'elaichi', 'cumin', 'jeera', 'turmeric', 'haldi', 'asafoetida', 'hing',
    'salt', 'namak', 'masala', 'chilli', 'mirch', 'cinnamon', 'dalchini', 'clove', 'laung',
    'pepper', 'methi', 'mustard', 'rai', 'saffron', 'kesar', 'spice',
  ],
  'dry goods': [
    'sugar', 'chini', 'jaggery', 'gur', 'dal', 'lentil', 'toor', 'moong', 'chana',
    'rice', 'chawal', 'flour', 'atta', 'maida', 'besan', 'sooji', 'rava',
    'cashew', 'kaju', 'almond', 'badam', 'pista', 'pistachio', 'raisin', 'kishmish', 'nut', 'oil',
  ],
};

export const CATEGORY_LABELS = {
  produce: 'Produce',
  dairy: 'Dairy & Ghee',
  spices: 'Spices & Seasoning',
  'dry goods': 'Dry Goods & Staples',
  other: 'Other',
};

export function categorizeIngredient(name) {
  const lower = (name || '').toLowerCase();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return cat;
    }
  }
  return 'other';
}

export function groupShoppingList(scaledIngredients) {
  const groups = {
    produce: [],
    dairy: [],
    spices: [],
    'dry goods': [],
    other: [],
  };

  for (const ing of scaledIngredients || []) {
    const cat = categorizeIngredient(ing.name);
    groups[cat].push(ing);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([category, items]) => ({
      category,
      label: CATEGORY_LABELS[category] || category,
      items,
    }));
}

export function formatShoppingListText(title, targetServings, grouped) {
  const lines = [`Shopping List — ${title} (${targetServings} servings)`, ''];
  for (const group of grouped) {
    lines.push(`${group.label.toUpperCase()}:`);
    for (const item of group.items) {
      const approx = item.confidence === 'low' ? ' (approximate, buy a little extra)' : '';
      lines.push(`[ ] ${item.scaledQuantity} ${item.unit} ${item.name}${approx}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
