/**
 * ChefSync — Structured Meal Preparation Task-DAG Dataset
 *
 * Schema inspired by the English Recipe Flow Graph (r-FG) Corpus (actions, tools,
 * dependencies) combined with step durations calibrated against Food.com Recipes
 * and Extended 64K Recipes timing distributions.
 */

const RESOURCE_META = {
  cook: {
    id: 'cook',
    label: 'Chef Hands',
    short: 'Chef',
    icon: '👨‍🍳',
    color: '#EA580C',
    bg: '#FFEDD5',
    defaultCap: 1,
    min: 1,
    max: 3,
    adjustable: true,
    description: 'Active hands-on attention (chopping, stirring, searing, plating).'
  },
  burner: {
    id: 'burner',
    label: 'Stove Burners',
    short: 'Burner',
    icon: '🔥',
    color: '#DC2626',
    bg: '#FEE2E2',
    defaultCap: 2,
    min: 1,
    max: 4,
    adjustable: true,
    description: 'Gas or induction hobs for boiling, simmering, and stir-frying.'
  },
  rice_cooker: {
    id: 'rice_cooker',
    label: 'Rice Cooker',
    short: 'Rice Cooker',
    icon: '🍚',
    color: '#0284C7',
    bg: '#E0F2FE',
    defaultCap: 1,
    min: 1,
    max: 2,
    adjustable: false,
    description: 'Unattended soaking, steaming, and keep-warm rice appliance.'
  },
  oven: {
    id: 'oven',
    label: 'Oven / Air Fryer',
    short: 'Oven',
    icon: '♨️',
    color: '#D97706',
    bg: '#FEF3C7',
    defaultCap: 1,
    min: 1,
    max: 2,
    adjustable: true,
    description: 'Baking and roasting racks for passive high-heat cooking.'
  },
  sink: {
    id: 'sink',
    label: 'Kitchen Sink',
    short: 'Sink',
    icon: '💧',
    color: '#0891B2',
    bg: '#CFFAFE',
    defaultCap: 1,
    min: 1,
    max: 2,
    adjustable: false,
    description: 'Washing produce, rinsing grains, draining pasta, and water-bath thawing.'
  },
  board: {
    id: 'board',
    label: 'Prep Board',
    short: 'Board',
    icon: '🪵',
    color: '#65A30D',
    bg: '#ECFCCB',
    defaultCap: 1,
    min: 1,
    max: 2,
    adjustable: false,
    description: 'Chopping, peeling, slicing, blending, and seasoning workspace.'
  },
  microwave: {
    id: 'microwave',
    label: 'Kettle / Micro',
    short: 'Kettle/Micro',
    icon: '⚡',
    color: '#7C3AED',
    bg: '#EDE9FE',
    defaultCap: 1,
    min: 1,
    max: 2,
    adjustable: false,
    description: 'Rapid heating, steeping hot drinks, or quick steaming.'
  }
};

const DISH_COLORS = {
  'Garlic Prawns': '#EA580C',
  'Steamed Rice': '#0284C7',
  'Garlic Spinach': '#15803D',
  'Corn Omelette': '#D97706',
  'Corn Broth': '#CA8A04',
  'Shared Prep': '#64748B',
  'Serving': '#7C3AED',
  'Coconut Rice': '#0284C7',
  'Spicy Sambal': '#DC2626',
  'Crispy Sides': '#D97706',
  'Spiced Chicken': '#B45309',
  'Eggs & Fresh': '#15803D',
  'Teh Tarik': '#9333EA',
  'Prawn Pasta': '#EA580C',
  'Garlic Bread': '#D97706',
  'Rocket Salad': '#15803D',
  'Starter Soup': '#DC2626',
  'Roast Chicken': '#C2410C',
  'Garlic Potatoes': '#D97706',
  'Glazed Carrots': '#EA580C',
  'Mushroom Gravy': '#78350F',
  'Greens & Salad': '#15803D',
  'Custom Dish': '#2563EB'
};

const MEAL_PRESETS = [
  {
    id: 'john_prawn',
    name: "Prawn, Spinach, Egg & Corn Rice Dinner",
    emoji: '🍤',
    badge: 'Signature Challenge',
    difficulty: 'Medium',
    difficultyStars: 2,
    tagline: 'Frozen prawns, jasmine rice, baby spinach, sweet corn & golden omelette — stop waiting around for thawing!',
    story: 'A classic weeknight home dinner: frozen prawns need 10 minutes to thaw in the sink, jasmine rice needs 20 minutes in the rice cooker, and three hot stir-fry dishes compete for your burners right at the finish.',
    ingredients: ['Frozen Prawns', 'Baby Spinach', 'Jasmine Rice', 'Eggs', 'Sweet Corn', 'Garlic & Butter'],
    defaultCaps: { cook: 1, burner: 2, rice_cooker: 1, sink: 1, board: 1, oven: 1, microwave: 1 },
    tasks: [
      { id: 'thaw_prawn', name: 'Thaw Frozen Prawns', icon: '🧊', dur: 10, active: false, res: ['sink'], deps: [], hot: false, dish: 'Garlic Prawns', note: 'Cold-water bowl thaw in the sink (hands-free once started).' },
      { id: 'rinse_rice', name: 'Wash & Measure Rice', icon: '🌾', dur: 2, active: true, res: ['sink'], deps: [], hot: false, dish: 'Steamed Rice', note: 'Rinse jasmine rice twice until water runs mostly clear.' },
      { id: 'soak_rice', name: 'Soak Rice (Fluffy Grain)', icon: '🫧', dur: 4, active: false, res: ['rice_cooker'], deps: ['rinse_rice'], hot: false, dish: 'Steamed Rice', note: 'Brief passive soak inside the rice cooker pot before steaming.' },
      { id: 'cook_rice', name: 'Steam Jasmine Rice', icon: '🍚', dur: 16, active: false, res: ['rice_cooker'], deps: ['soak_rice'], hot: false, dish: 'Steamed Rice', note: 'Automatic rice cooker cycle (holds warm when done).' },
      { id: 'wash_spinach', name: 'Wash & Trim Spinach', icon: '🥬', dur: 2, active: true, res: ['sink'], deps: [], hot: false, dish: 'Garlic Spinach', note: 'Rinse baby spinach leaves and shake dry.' },
      { id: 'prep_aromatics', name: 'Mince Garlic & Ginger', icon: '🧄', dur: 3, active: true, res: ['board'], deps: [], hot: false, dish: 'Shared Prep', note: 'Shared aromatics for prawns, spinach, and broth.' },
      { id: 'shuck_corn', name: 'Prep Sweet Corn Kernels', icon: '🌽', dur: 2, active: true, res: ['board'], deps: [], hot: false, dish: 'Corn Omelette', note: 'Slice kernels off the cob (or open & portion).' },
      { id: 'boil_corn', name: 'Simmer Sweet Corn', icon: '🫕', dur: 6, active: false, res: ['burner'], deps: ['shuck_corn'], hot: false, dish: 'Corn Omelette', note: 'Gentle passive simmer until tender and sweet.' },
      { id: 'whisk_eggs', name: 'Crack & Whisk Eggs', icon: '🥚', dur: 2, active: true, res: [], deps: [], hot: false, dish: 'Corn Omelette', note: 'Beat eggs with a pinch of white pepper and sesame oil.' },
      { id: 'devein_prawn', name: 'Peel & Devein Prawns', icon: '🍤', dur: 3, active: true, res: ['board'], deps: ['thaw_prawn'], hot: false, dish: 'Garlic Prawns', note: 'Shell thawed prawns and pat dry for crisp searing.' },
      { id: 'marinate_prawn', name: 'Marinate Garlic Prawns', icon: '🥣', dur: 5, active: false, res: [], deps: ['devein_prawn', 'prep_aromatics'], hot: false, dish: 'Garlic Prawns', note: 'Rest prawns in garlic, light soy & pepper (hands-free).' },
      { id: 'drain_corn', name: 'Drain Corn & Fold in Eggs', icon: '🥄', dur: 1, active: true, res: ['sink'], deps: ['boil_corn', 'whisk_eggs'], hot: false, dish: 'Corn Omelette', note: 'Drain hot corn and mix straight into beaten eggs.' },
      { id: 'boil_soup_base', name: 'Simmer Clear Corn Broth', icon: '🍲', dur: 5, active: false, res: ['burner'], deps: ['prep_aromatics'], hot: true, dish: 'Corn Broth', note: 'Light aromatic broth — best served steaming hot.' },
      { id: 'fry_prawns', name: 'Sear Garlic Butter Prawns', icon: '🔥', dur: 4, active: true, res: ['burner'], deps: ['marinate_prawn'], hot: true, dish: 'Garlic Prawns', note: 'High-heat sear until pink and caramelized — serve hot!' },
      { id: 'saute_spinach', name: 'Wok-Toss Baby Spinach', icon: '🥦', dur: 3, active: true, res: ['burner'], deps: ['wash_spinach', 'prep_aromatics'], hot: true, dish: 'Garlic Spinach', note: 'Quick garlic stir-fry until glossy green — serve hot!' },
      { id: 'fry_omelette', name: 'Pan-Fry Corn Omelette', icon: '🍳', dur: 3, active: true, res: ['burner'], deps: ['drain_corn'], hot: true, dish: 'Corn Omelette', note: 'Fluffy golden skillet omelette — serve hot!' },
      { id: 'fluff_rice', name: 'Fluff & Scoop Steamed Rice', icon: '🍚', dur: 1, active: true, res: ['rice_cooker'], deps: ['cook_rice'], hot: true, dish: 'Steamed Rice', note: 'Fluff fragrant rice and scoop into warm bowls.' },
      { id: 'plate_meal', name: 'Plate & Serve Dinner', icon: '🍽️', dur: 2, active: true, res: [], deps: ['fry_prawns', 'saute_spinach', 'fry_omelette', 'boil_soup_base', 'fluff_rice'], hot: false, dish: 'Serving', note: 'Bring all four dishes together to the dining table!' }
    ]
  },
  {
    id: 'nasi_lemak',
    name: 'Nasi Lemak Royale Express',
    emoji: '🍛',
    badge: 'Crowd Favorite',
    difficulty: 'Hard',
    difficultyStars: 3,
    tagline: 'Fragrant coconut pandan rice, caramelized sambal tumis, spiced crispy chicken, anchovies & frothy teh tarik.',
    story: 'A beloved Malaysian feast with 19 interlocking tasks! Dried chilies soak while coconut rice steams, sambal simmers on one burner while crispy spiced chicken fries on the other, and everything meets on a banana leaf.',
    ingredients: ['Jasmine Rice & Santan', 'Dried Chilies & Shallots', 'Chicken', 'Ikan Bilis & Peanuts', 'Eggs', 'Cucumber & Tea'],
    defaultCaps: { cook: 1, burner: 2, rice_cooker: 1, sink: 1, board: 1, oven: 1, microwave: 1 },
    tasks: [
      { id: 'soak_chili', name: 'Soak Dried Chilies', icon: '🌶️', dur: 9, active: false, res: ['sink'], deps: [], hot: false, dish: 'Spicy Sambal', note: 'Soften dried chilies in warm water (passive).' },
      { id: 'rinse_rice', name: 'Wash Rice & Infuse Santan', icon: '🥥', dur: 3, active: true, res: ['sink'], deps: [], hot: false, dish: 'Coconut Rice', note: 'Rinse rice, add coconut milk, knotted pandan & ginger.' },
      { id: 'cook_rice', name: 'Steam Coconut Pandan Rice', icon: '🍚', dur: 18, active: false, res: ['rice_cooker'], deps: ['rinse_rice'], hot: false, dish: 'Coconut Rice', note: 'Automatic coconut rice steaming cycle.' },
      { id: 'boil_eggs', name: 'Boil Jammy-Yolk Eggs', icon: '🥚', dur: 9, active: false, res: ['burner'], deps: [], hot: false, dish: 'Eggs & Fresh', note: 'Simmer eggs gently for soft golden yolks.' },
      { id: 'ice_eggs', name: 'Ice-Bath & Peel Eggs', icon: '🧊', dur: 2, active: true, res: ['sink'], deps: ['boil_eggs'], hot: false, dish: 'Eggs & Fresh', note: 'Cool under running water and peel cleanly.' },
      { id: 'rinse_bilis', name: 'Wash & Pat Dry Ikan Bilis', icon: '🐟', dur: 2, active: true, res: ['sink'], deps: [], hot: false, dish: 'Crispy Sides', note: 'Quick rinse and pat bone-dry for maximum crunch.' },
      { id: 'slice_aromatics', name: 'Slice Shallots & Lemongrass', icon: '🧅', dur: 3, active: true, res: ['board'], deps: [], hot: false, dish: 'Shared Prep', note: 'Prep base aromatics for sambal and spiced chicken.' },
      { id: 'slice_cucumber', name: 'Slice Crisp Cucumber & Lime', icon: '🥒', dur: 2, active: true, res: ['board'], deps: [], hot: false, dish: 'Eggs & Fresh', note: 'Chilled cooling slices for plating.' },
      { id: 'blend_paste', name: 'Blend Chili Sambal Paste', icon: '🥣', dur: 2, active: true, res: ['board'], deps: ['soak_chili', 'slice_aromatics'], hot: false, dish: 'Spicy Sambal', note: 'Grind soaked chilies, shallots, garlic & belacan.' },
      { id: 'fry_peanuts', name: 'Fry Crispy Peanuts', icon: '🥜', dur: 3, active: true, res: ['burner'], deps: [], hot: false, dish: 'Crispy Sides', note: 'Golden roasted groundnuts drained on paper.' },
      { id: 'fry_bilis', name: 'Fry Crispy Ikan Bilis', icon: '✨', dur: 3, active: true, res: ['burner'], deps: ['rinse_bilis'], hot: false, dish: 'Crispy Sides', note: 'Crisp golden anchovies in shallow oil.' },
      { id: 'saute_sambal', name: 'Bloom Sambal (Pecah Minyak)', icon: '🔥', dur: 4, active: true, res: ['burner'], deps: ['blend_paste'], hot: false, dish: 'Spicy Sambal', note: 'Stir-fry paste until fragrant oil separates.' },
      { id: 'simmer_sambal', name: 'Caramelize Onion Sambal', icon: '🍲', dur: 8, active: false, res: ['burner'], deps: ['saute_sambal'], hot: true, dish: 'Spicy Sambal', note: 'Add tamarind, palm sugar & sliced onions; simmer low.' },
      { id: 'marinate_ayam', name: 'Spice-Rub Ayam Berempah', icon: '🍗', dur: 3, active: true, res: ['board'], deps: ['slice_aromatics'], hot: false, dish: 'Spiced Chicken', note: 'Coat chicken with turmeric, lemongrass & curry leaves.' },
      { id: 'rest_ayam', name: 'Rest Spiced Chicken', icon: '⏳', dur: 6, active: false, res: [], deps: ['marinate_ayam'], hot: false, dish: 'Spiced Chicken', note: 'Let spices penetrate deeply (passive wait).' },
      { id: 'fry_ayam', name: 'Crispy Fry Spiced Chicken', icon: '🍗', dur: 7, active: false, res: ['burner'], deps: ['rest_ayam'], hot: true, dish: 'Spiced Chicken', note: 'Deep-fry until crackling golden brown — serve piping hot!' },
      { id: 'brew_teh', name: 'Brew Frothy Teh Tarik', icon: '🧋', dur: 4, active: false, res: ['microwave'], deps: [], hot: true, dish: 'Teh Tarik', note: 'Steep strong black tea and whisk with condensed milk.' },
      { id: 'fluff_rice', name: 'Fluff Aromatic Pandan Rice', icon: '🍚', dur: 1, active: true, res: ['rice_cooker'], deps: ['cook_rice'], hot: true, dish: 'Coconut Rice', note: 'Discard pandan knot and fluff steaming grains.' },
      { id: 'plate_nl', name: 'Assemble Banana-Leaf Feast', icon: '🍽️', dur: 2, active: true, res: [], deps: ['fluff_rice', 'simmer_sambal', 'fry_peanuts', 'fry_bilis', 'ice_eggs', 'slice_cucumber', 'fry_ayam', 'brew_teh'], hot: false, dish: 'Serving', note: 'Plate everything warm with crisp sides and hot teh tarik!' }
    ]
  },
  {
    id: 'prawn_pasta',
    name: 'Creamy Garlic Prawn Pasta & Bread',
    emoji: '🍝',
    badge: 'Multi-Appliance',
    difficulty: 'Medium',
    difficultyStars: 2,
    tagline: 'Al dente spaghetti in parmesan garlic cream, crispy oven-baked cheesy bread, rocket salad & warm tomato soup.',
    story: 'Coordinate an oven, two stove burners, sink, prep board, and kettle all at once so your garlic bread exits the oven at the exact minute your emulsified prawn pasta hits the bowl.',
    ingredients: ['Spaghetti', 'Frozen Prawns', 'Cream & Parmesan', 'Baguette & Butter', 'Rocket Greens', 'Tomato Soup'],
    defaultCaps: { cook: 1, burner: 2, rice_cooker: 1, sink: 1, board: 1, oven: 1, microwave: 1 },
    tasks: [
      { id: 'preheat_oven', name: 'Preheat Oven (200°C)', icon: '♨️', dur: 8, active: false, res: ['oven'], deps: [], hot: false, dish: 'Garlic Bread', note: 'Hands-free oven preheat.' },
      { id: 'thaw_prawns', name: 'Thaw Frozen Prawns', icon: '🧊', dur: 10, active: false, res: ['sink'], deps: [], hot: false, dish: 'Prawn Pasta', note: 'Submerged cold-water thaw in sink.' },
      { id: 'boil_water', name: 'Heat Salted Pasta Water', icon: '💧', dur: 7, active: false, res: ['burner'], deps: [], hot: false, dish: 'Prawn Pasta', note: 'Bring large pot of heavily salted water to a rolling boil.' },
      { id: 'chop_herbs', name: 'Mince Garlic & Parsley', icon: '🌿', dur: 3, active: true, res: ['board'], deps: [], hot: false, dish: 'Shared Prep', note: 'Finely mince garlic, fresh parsley & lemon zest.' },
      { id: 'prep_bread', name: 'Slice & Butter Baguette', icon: '🥖', dur: 3, active: true, res: ['board'], deps: ['chop_herbs'], hot: false, dish: 'Garlic Bread', note: 'Score crusty loaf and brush with herb garlic butter.' },
      { id: 'grate_cheese', name: 'Grate Parmesan & Mozzarella', icon: '🧀', dur: 2, active: true, res: ['board'], deps: [], hot: false, dish: 'Shared Prep', note: 'Freshly grated cheeses for both pasta sauce and bread.' },
      { id: 'bake_bread', name: 'Bake Cheesy Garlic Bread', icon: '🍞', dur: 8, active: false, res: ['oven'], deps: ['preheat_oven', 'prep_bread', 'grate_cheese'], hot: true, dish: 'Garlic Bread', note: 'Bake until bubbling golden crisp — best served hot!' },
      { id: 'cook_pasta', name: 'Boil Spaghetti Al Dente', icon: '🍝', dur: 9, active: false, res: ['burner'], deps: ['boil_water'], hot: false, dish: 'Prawn Pasta', note: 'Passive rolling boil with occasional stir.' },
      { id: 'peel_prawns', name: 'Peel & Pat Dry Prawns', icon: '🍤', dur: 3, active: true, res: ['board'], deps: ['thaw_prawns'], hot: false, dish: 'Prawn Pasta', note: 'Remove shells and season with paprika & salt.' },
      { id: 'sear_prawns', name: 'Sear Garlic-Chili Prawns', icon: '🔥', dur: 3, active: true, res: ['burner'], deps: ['peel_prawns', 'chop_herbs'], hot: false, dish: 'Prawn Pasta', note: 'Flash-sear prawns in olive oil and butter.' },
      { id: 'reduce_cream', name: 'Reduce Parmesan Cream Sauce', icon: '🫕', dur: 6, active: false, res: ['burner'], deps: ['sear_prawns', 'grate_cheese'], hot: false, dish: 'Prawn Pasta', note: 'Gentle simmer until velvety smooth.' },
      { id: 'drain_pasta', name: 'Drain Spaghetti & Keep Water', icon: '💧', dur: 1, active: true, res: ['sink'], deps: ['cook_pasta'], hot: false, dish: 'Prawn Pasta', note: 'Drain in colander, saving a ladle of starchy water.' },
      { id: 'toss_pasta', name: 'Emulsify Pasta & Prawn Sauce', icon: '🍝', dur: 2, active: true, res: ['burner'], deps: ['drain_pasta', 'reduce_cream'], hot: true, dish: 'Prawn Pasta', note: 'Toss over low heat until glossy — serve immediately!' },
      { id: 'wash_greens', name: 'Wash & Spin Rocket Salad', icon: '🥗', dur: 2, active: true, res: ['sink'], deps: [], hot: false, dish: 'Rocket Salad', note: 'Cold rinse and crisp dry.' },
      { id: 'dress_salad', name: 'Whisk Balsamic & Toss Salad', icon: '🫒', dur: 2, active: true, res: [], deps: ['wash_greens'], hot: false, dish: 'Rocket Salad', note: 'Light olive oil & aged balsamic vinaigrette.' },
      { id: 'warm_soup', name: 'Warm Tomato Starter Soup', icon: '🥣', dur: 4, active: false, res: ['microwave'], deps: [], hot: true, dish: 'Starter Soup', note: 'Heat roasted tomato basil soup to serving temp.' },
      { id: 'plate_pasta', name: 'Twirl Pasta, Slice Bread & Serve', icon: '🍽️', dur: 2, active: true, res: [], deps: ['toss_pasta', 'bake_bread', 'dress_salad', 'warm_soup'], hot: false, dish: 'Serving', note: 'Finish with lemon zest, cracked pepper & serve hot!' }
    ]
  },
  {
    id: 'roast_feast',
    name: 'Sunday Honey-Herb Roast Feast',
    emoji: '🍗',
    badge: 'Boss Level',
    difficulty: 'Expert',
    difficultyStars: 3,
    tagline: 'Roast honey-herb chicken, crispy rosemary potatoes, glazed carrots, savory mushroom gravy & lemon salad.',
    story: 'The ultimate kitchen optimization boss fight! 18 tasks totaling 104 minutes sequentially, featuring long oven cycles, parboiling bottlenecks, and 5 hot dishes that must finish synchronized.',
    ingredients: ['Chicken Thighs', 'Baby Potatoes', 'Carrots & Broccoli', 'Mushrooms', 'Honey & Fresh Herbs', 'Salad Greens'],
    defaultCaps: { cook: 1, burner: 2, rice_cooker: 1, sink: 1, board: 1, oven: 2, microwave: 1 },
    tasks: [
      { id: 'preheat', name: 'Preheat Convection Oven (210°C)', icon: '♨️', dur: 8, active: false, res: ['oven'], deps: [], hot: false, dish: 'Roast Chicken', note: 'Bring oven up to roasting heat (uses 1 rack slot).' },
      { id: 'temper_chk', name: 'Temper & Pat Dry Chicken', icon: '🍗', dur: 7, active: false, res: ['sink'], deps: [], hot: false, dish: 'Roast Chicken', note: 'Unpack, rinse area, and dry skin for crisp roasting.' },
      { id: 'wash_veg', name: 'Scrub Potatoes, Carrots & Broccoli', icon: '🥕', dur: 3, active: true, res: ['sink'], deps: [], hot: false, dish: 'Shared Prep', note: 'Wash all root vegetables and florets thoroughly.' },
      { id: 'cut_potatoes', name: 'Cube Rosemary Potatoes', icon: '🥔', dur: 4, active: true, res: ['board'], deps: ['wash_veg'], hot: false, dish: 'Garlic Potatoes', note: 'Uniform bite-sized cubes for even crisping.' },
      { id: 'parboil_pot', name: 'Parboil Potatoes on High', icon: '🫕', dur: 8, active: false, res: ['burner'], deps: ['cut_potatoes'], hot: false, dish: 'Garlic Potatoes', note: 'Boil until edges soften for ultra-crispy oven crust.' },
      { id: 'drain_pot', name: 'Drain & Rough-Up in Olive Oil', icon: '💧', dur: 2, active: true, res: ['sink'], deps: ['parboil_pot'], hot: false, dish: 'Garlic Potatoes', note: 'Steam-dry in colander and shake with rosemary & oil.' },
      { id: 'herb_butter', name: 'Mix Honey-Garlic Herb Glaze', icon: '🍯', dur: 2, active: true, res: [], deps: [], hot: false, dish: 'Shared Prep', note: 'Whisk warm honey, butter, thyme & crushed garlic.' },
      { id: 'marinate_chk', name: 'Brush Chicken with Herb Glaze', icon: '🖌️', dur: 3, active: true, res: ['board'], deps: ['temper_chk', 'herb_butter'], hot: false, dish: 'Roast Chicken', note: 'Season generously and glaze chicken thighs on tray.' },
      { id: 'roast_chk', name: 'Roast Honey-Herb Chicken', icon: '🔥', dur: 20, active: false, res: ['oven'], deps: ['preheat', 'marinate_chk'], hot: false, dish: 'Roast Chicken', note: 'Hands-free oven roast until golden caramelized.' },
      { id: 'roast_pot', name: 'Roast Crispy Garlic Potatoes', icon: '🥔', dur: 16, active: false, res: ['oven'], deps: ['preheat', 'drain_pot'], hot: true, dish: 'Garlic Potatoes', note: 'Roast on second rack until crackling crisp — serve hot!' },
      { id: 'cut_carrots', name: 'Baton Carrots & Slice Mushrooms', icon: '🍄', dur: 3, active: true, res: ['board'], deps: ['wash_veg'], hot: false, dish: 'Shared Prep', note: 'Prep sides while main roast cooks.' },
      { id: 'glaze_carrots', name: 'Pan-Glaze Honey Carrots', icon: '🥕', dur: 5, active: true, res: ['burner'], deps: ['cut_carrots', 'herb_butter'], hot: true, dish: 'Glazed Carrots', note: 'Toss carrots in butter glaze until tender-crisp.' },
      { id: 'saute_mush', name: 'Sauté Thyme Mushrooms', icon: '🍄', dur: 3, active: true, res: ['burner'], deps: ['cut_carrots'], hot: false, dish: 'Mushroom Gravy', note: 'Brown mushrooms deeply for rich gravy flavor.' },
      { id: 'simmer_gravy', name: 'Simmer Savory Mushroom Gravy', icon: '🍲', dur: 7, active: false, res: ['burner'], deps: ['saute_mush'], hot: true, dish: 'Mushroom Gravy', note: 'Simmer stock & roux until glossy thick — serve hot!' },
      { id: 'steam_broc', name: 'Steam Garlic Broccoli', icon: '🥦', dur: 4, active: false, res: ['microwave'], deps: ['wash_veg'], hot: true, dish: 'Greens & Salad', note: 'Vibrant tender-crisp green broccoli florets.' },
      { id: 'rest_chk', name: 'Rest Roast Chicken (Juices Lock)', icon: '⏳', dur: 5, active: false, res: [], deps: ['roast_chk'], hot: true, dish: 'Roast Chicken', note: 'Tent loosely with foil so juices redistribute.' },
      { id: 'toss_salad', name: 'Toss Lemon Herb Garden Salad', icon: '🥗', dur: 2, active: true, res: ['board'], deps: [], hot: false, dish: 'Greens & Salad', note: 'Fresh crisp greens with lemon vinaigrette.' },
      { id: 'carve_plate', name: 'Carve, Pour Gravy & Serve Feast', icon: '🍽️', dur: 2, active: true, res: [], deps: ['rest_chk', 'roast_pot', 'glaze_carrots', 'simmer_gravy', 'steam_broc', 'toss_salad'], hot: false, dish: 'Serving', note: 'Present the complete Sunday feast piping hot!' }
    ]
  }
];

function cloneMeal(meal) {
  return JSON.parse(JSON.stringify(meal));
}

function getDishColor(dishName) {
  return DISH_COLORS[dishName] || '#475569';
}

function formatFactorialApprox(n) {
  if (n <= 1) return '1';
  if (n <= 12) {
    let f = 1;
    for (let i = 2; i <= n; i++) f *= i;
    return f.toLocaleString();
  }
  // Stirling / log10 sum
  let log10Sum = 0;
  for (let i = 2; i <= n; i++) log10Sum += Math.log10(i);
  const exp = Math.floor(log10Sum);
  const mant = Math.pow(10, log10Sum - exp).toFixed(2);
  return `${mant} × 10^${exp}`;
}
