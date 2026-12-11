/**
 * Bundled starter food database.
 *
 * Values are per 100 g of the food AS EATEN (cooked / prepared). They are
 * typical figures drawn from published references — IFCT 2017 (Indian Food
 * Composition Tables, NIN) for Indian dishes and USDA FoodData Central for
 * raw ingredients — rounded to realistic precision. Home recipes vary a lot
 * (oil, ghee, coconut, portion size), so every seed entry is marked
 * `estimated`, never `verified`, until checked against the source tables.
 *
 * Tuple: [slug, name, altNames, category, servingUnit, servingGrams,
 *         kcal, protein g, carbs g, fat g, fiber g]   (all per 100 g)
 * altNames: lower-case alternative / regional names, space separated, for search.
 */

export interface SeedCategory {
  slug: string;
  name: string;
}

export const SEED_CATEGORIES: readonly SeedCategory[] = [
  { slug: 'tiffin', name: 'South Indian tiffin' },
  { slug: 'breads', name: 'Rice & breads' },
  { slug: 'millets', name: 'Millets & grains' },
  { slug: 'pulses', name: 'Dals, legumes & sundal' },
  { slug: 'curries', name: 'Curries & gravies' },
  { slug: 'rice_dishes', name: 'Rice dishes & meals' },
  { slug: 'dairy', name: 'Milk & dairy' },
  { slug: 'protein', name: 'Eggs, meat & fish' },
  { slug: 'vegetables', name: 'Vegetables' },
  { slug: 'fruits', name: 'Fruits' },
  { slug: 'nuts', name: 'Nuts & seeds' },
  { slug: 'snacks', name: 'Snacks & sweets' },
  { slug: 'beverages', name: 'Beverages' },
  { slug: 'fats_sugars', name: 'Oils, fats & sugars' },
];

export type SeedFoodTuple = readonly [
  slug: string,
  name: string,
  altNames: string,
  category: string,
  servingUnit: string,
  servingGrams: number,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
];

export const SEED_FOODS: readonly SeedFoodTuple[] = [
  // ── South Indian tiffin ──
  ['idli', 'Idli', 'idly iddli', 'tiffin', 'piece', 40, 132, 4.5, 28, 0.5, 1.5],
  ['dosa-plain', 'Dosa, plain', 'dosai thosai sada dosa', 'tiffin', 'piece', 80, 196, 4.5, 30, 6.5, 1.5],
  ['dosa-masala', 'Masala dosa', 'masala dosai', 'tiffin', 'piece', 175, 183, 4, 26, 7, 2],
  ['dosa-rava', 'Rava dosa', 'rava dosai sooji dosa', 'tiffin', 'piece', 80, 210, 4, 30, 8, 1],
  ['dosa-ragi', 'Ragi dosa', 'kezhvaragu dosai finger millet dosa', 'tiffin', 'piece', 70, 168, 4, 28, 4.5, 3],
  ['uttapam', 'Uttapam', 'uthappam oothappam', 'tiffin', 'piece', 120, 177, 5, 28, 5, 2],
  ['pongal', 'Ven pongal', 'khara pongal ven pongal', 'tiffin', 'bowl', 200, 152, 4.5, 20, 6, 1.5],
  ['upma', 'Rava upma', 'uppuma uppittu sooji upma', 'tiffin', 'bowl', 200, 151, 3.5, 22, 5.5, 1.5],
  ['poha', 'Poha', 'aval avalakki flattened rice', 'tiffin', 'bowl', 150, 160, 3, 27, 4.5, 1.5],
  ['medu-vada', 'Medu vada', 'ulundu vadai urad vada', 'tiffin', 'piece', 50, 301, 9, 28, 17, 4],
  ['appam', 'Appam', 'aappam palappam', 'tiffin', 'piece', 60, 148, 2.5, 30, 2, 1],
  ['idiyappam', 'Idiyappam', 'string hoppers nool puttu', 'tiffin', 'piece', 40, 146, 2.5, 33, 0.5, 0.8],
  ['puttu', 'Puttu', 'pittu', 'tiffin', 'serving', 100, 158, 3, 33, 1.5, 2],
  ['coconut-chutney', 'Coconut chutney', 'thengai chutney', 'tiffin', 'tbsp', 15, 204, 2.5, 8, 18, 4],
  ['tomato-chutney', 'Tomato chutney', 'thakkali chutney', 'tiffin', 'tbsp', 15, 110, 1.5, 9, 7.5, 2],
  ['sambar', 'Sambar', 'sambhar kuzhambu', 'tiffin', 'bowl', 150, 66, 3, 9, 2, 2.5],
  ['rasam', 'Rasam', 'saathamudhu chaaru', 'tiffin', 'bowl', 150, 31, 1, 4.5, 1, 0.5],

  // ── Rice & breads ──
  ['rice-white', 'White rice, cooked', 'sadam chawal annam steamed rice', 'breads', 'cup', 150, 130, 2.7, 28.2, 0.3, 0.4],
  ['rice-brown', 'Brown rice, cooked', 'brown chawal', 'breads', 'cup', 150, 112, 2.3, 23.5, 0.8, 1.8],
  ['rice-red', 'Red rice (matta), cooked', 'kerala matta rice rosematta', 'breads', 'cup', 150, 118, 2.5, 25, 0.6, 1.6],
  ['chapati', 'Chapati / roti, plain', 'phulka roti chappathi', 'breads', 'piece', 40, 264, 9, 50, 2.5, 7],
  ['chapati-ghee', 'Chapati with ghee', 'ghee roti chappathi', 'breads', 'piece', 45, 297, 8, 46, 9, 6],
  ['paratha', 'Paratha, plain', 'parotta parantha', 'breads', 'piece', 80, 323, 6.4, 45, 13, 4],
  ['kerala-parotta', 'Kerala parotta', 'malabar parotta porotta', 'breads', 'piece', 90, 350, 7, 47, 15, 2],
  ['poori', 'Poori', 'puri', 'breads', 'piece', 25, 379, 7, 45, 19, 3],
  ['naan', 'Naan', 'nan', 'breads', 'piece', 90, 290, 9, 50, 5.5, 2],
  ['bread-white', 'White bread', 'bread slice', 'breads', 'slice', 25, 265, 9, 49, 3.2, 2.7],
  ['bread-wheat', 'Whole wheat bread', 'brown bread atta bread', 'breads', 'slice', 30, 247, 13, 41, 3.4, 7],

  // ── Millets & grains ──
  ['ragi-mudde', 'Ragi ball (mudde)', 'ragi kali kezhvaragu kali finger millet', 'millets', 'piece', 150, 101, 2.3, 22, 0.4, 3],
  ['ragi-koozh', 'Ragi koozh / porridge', 'ragi kanji ragi java ragi malt', 'millets', 'cup', 250, 48, 1.2, 10, 0.3, 1],
  ['kambu-koozh', 'Kambu koozh', 'kambu kanji pearl millet porridge bajra', 'millets', 'cup', 250, 51, 1.5, 10, 0.6, 1],
  ['bajra-roti', 'Bajra roti', 'kambu roti pearl millet roti bhakri', 'millets', 'piece', 50, 280, 7.5, 50, 5.5, 6],
  ['jowar-roti', 'Jowar roti', 'cholam roti sorghum bhakri jolada rotti', 'millets', 'piece', 50, 272, 7.5, 55, 2.5, 6],
  ['foxtail-millet', 'Foxtail millet, cooked', 'thinai kangni navane', 'millets', 'cup', 150, 120, 3.3, 24, 1.2, 2.5],
  ['little-millet', 'Little millet, cooked', 'samai kutki saame', 'millets', 'cup', 150, 115, 2.5, 23, 1.5, 2.5],
  ['kodo-millet', 'Kodo millet, cooked', 'varagu kodra', 'millets', 'cup', 150, 108, 2.8, 22, 1, 3],
  ['quinoa', 'Quinoa, cooked', '', 'millets', 'cup', 150, 120, 4.4, 21.3, 1.9, 2.8],
  ['oats-cooked', 'Oats porridge (water)', 'oatmeal kanji', 'millets', 'bowl', 200, 71, 2.5, 12, 1.5, 1.7],
  ['oats-dry', 'Rolled oats, dry', 'oats', 'millets', 'g', 40, 379, 13.2, 67.7, 6.5, 10.1],

  // ── Dals, legumes & sundal ──
  ['dal-toor', 'Toor dal, cooked', 'paruppu arhar dal tuvar dal', 'pulses', 'bowl', 150, 111, 6, 15, 3, 3.5],
  ['dal-moong', 'Moong dal, cooked', 'pasi paruppu yellow dal', 'pulses', 'bowl', 150, 106, 7, 15, 2, 2.5],
  ['dal-makhani', 'Dal makhani', 'maa ki dal', 'pulses', 'bowl', 150, 143, 6, 14, 7, 4.5],
  ['chole', 'Chole / chana masala', 'chickpea curry chana masala', 'pulses', 'bowl', 150, 150, 7, 18, 5.5, 6],
  ['rajma', 'Rajma curry', 'kidney bean curry', 'pulses', 'bowl', 150, 131, 6.5, 16, 4.5, 5.5],
  ['chickpeas-boiled', 'Chickpeas, boiled', 'kondakadalai kabuli chana', 'pulses', 'cup', 160, 164, 8.9, 27.4, 2.6, 7.6],
  ['kidney-beans-boiled', 'Kidney beans, boiled', 'rajma', 'pulses', 'cup', 170, 127, 8.7, 22.8, 0.5, 6.4],
  ['lentils-boiled', 'Lentils (masoor), boiled', 'masoor dal', 'pulses', 'cup', 200, 116, 9, 20.1, 0.4, 7.9],
  ['moong-whole-boiled', 'Green gram (whole), boiled', 'pachai payaru sabut moong', 'pulses', 'cup', 200, 105, 7, 19.2, 0.4, 7.6],
  ['sundal-chana', 'Chana sundal', 'kondakadalai sundal chickpea sundal', 'pulses', 'bowl', 100, 175, 8.5, 25, 4.5, 7],
  ['sundal-moong', 'Moong sundal', 'pasi paruppu sundal payaru sundal', 'pulses', 'bowl', 100, 125, 7.5, 18, 2.5, 6],
  ['sundal-peanut', 'Peanut sundal (boiled peanuts)', 'verkadalai sundal boiled groundnut', 'pulses', 'bowl', 100, 312, 13, 20, 20, 8],
  ['sprouts-moong', 'Moong sprouts', 'sprouted green gram mulaikattiya payaru', 'pulses', 'cup', 100, 30, 3, 5.9, 0.2, 1.8],

  // ── Curries & gravies ──
  ['chicken-curry', 'Chicken curry', 'kozhi kuzhambu chicken gravy', 'curries', 'bowl', 150, 153, 14, 4, 9, 1],
  ['mutton-curry', 'Mutton curry', 'mutton kuzhambu goat curry', 'curries', 'bowl', 150, 198, 14, 4, 14, 1],
  ['fish-curry', 'Fish curry', 'meen kuzhambu', 'curries', 'bowl', 150, 123, 12, 4, 6.5, 0.8],
  ['egg-curry', 'Egg curry', 'muttai kuzhambu anda curry', 'curries', 'bowl', 150, 151, 8, 5, 11, 1],
  ['paneer-butter-masala', 'Paneer butter masala', 'paneer makhani', 'curries', 'bowl', 150, 222, 8, 8, 17.5, 1.5],
  ['palak-paneer', 'Palak paneer', 'spinach paneer', 'curries', 'bowl', 150, 151, 7, 6, 11, 2],
  ['mixed-veg-curry', 'Mixed vegetable curry', 'kurma veg kurma sabzi', 'curries', 'bowl', 150, 100, 2.5, 9, 6, 3],
  ['aloo-sabzi', 'Potato curry', 'aloo sabzi urulai kizhangu', 'curries', 'bowl', 150, 122, 2, 16, 5.5, 2],
  ['poriyal', 'Poriyal (veg stir-fry with coconut)', 'thoran beans poriyal cabbage poriyal', 'curries', 'bowl', 100, 92, 2.5, 8, 5.5, 3.5],
  ['avial', 'Avial', 'aviyal', 'curries', 'bowl', 150, 110, 2.5, 8, 7.5, 3],
  ['kootu', 'Kootu', 'koottu dal vegetable', 'curries', 'bowl', 150, 95, 4, 10, 4, 3],
  ['vatha-kuzhambu', 'Vatha kuzhambu', 'kara kuzhambu puli kuzhambu', 'curries', 'bowl', 100, 120, 2, 10, 8, 2],

  // ── Rice dishes & meals ──
  ['curd-rice', 'Curd rice', 'thayir sadam mosaranna dahi chawal', 'rice_dishes', 'bowl', 200, 120, 3, 18, 4, 0.5],
  ['lemon-rice', 'Lemon rice', 'elumichai sadam chitranna', 'rice_dishes', 'bowl', 200, 169, 2.8, 27, 5.5, 1],
  ['tamarind-rice', 'Tamarind rice', 'puliyodharai puliogare', 'rice_dishes', 'bowl', 200, 180, 3, 28, 6.5, 1.5],
  ['sambar-rice', 'Sambar rice', 'sambar sadam bisi bele bath', 'rice_dishes', 'bowl', 250, 109, 3, 18, 2.8, 2],
  ['veg-pulao', 'Vegetable pulao / biryani', 'veg biryani pulav', 'rice_dishes', 'plate', 250, 149, 3, 23, 5, 1.5],
  ['chicken-biryani', 'Chicken biryani', 'kozhi biryani', 'rice_dishes', 'plate', 300, 178, 8, 22, 6.5, 1],
  ['khichdi', 'Khichdi', 'kichadi', 'rice_dishes', 'bowl', 200, 117, 4.5, 18, 3, 2],

  // ── Milk & dairy ──
  ['milk-whole', 'Milk, whole (cow)', 'paal doodh full cream', 'dairy', 'glass', 250, 61, 3.2, 4.8, 3.3, 0],
  ['milk-toned', 'Milk, toned (3% fat)', 'toned milk paal', 'dairy', 'glass', 250, 58, 3.1, 4.7, 3, 0],
  ['milk-skimmed', 'Milk, skimmed', 'skim milk', 'dairy', 'glass', 250, 34, 3.4, 5, 0.1, 0],
  ['milk-buffalo', 'Milk, buffalo', 'erumai paal bhains doodh', 'dairy', 'glass', 250, 97, 3.8, 5.2, 6.9, 0],
  ['curd', 'Curd (whole milk)', 'thayir dahi yogurt', 'dairy', 'bowl', 150, 61, 3.5, 4.7, 3.3, 0],
  ['buttermilk', 'Buttermilk (chaas)', 'mor chaas majjige', 'dairy', 'glass', 250, 15, 0.8, 1.2, 0.8, 0],
  ['lassi-sweet', 'Sweet lassi', 'lassi', 'dairy', 'glass', 250, 91, 3, 13, 3, 0],
  ['paneer', 'Paneer', 'cottage cheese', 'dairy', 'g', 50, 265, 18.3, 1.2, 20.8, 0],
  ['cheese', 'Cheese (cheddar / processed)', 'cheese slice', 'dairy', 'slice', 20, 403, 24.9, 1.3, 33.1, 0],
  ['greek-yogurt', 'Greek yogurt, plain', 'hung curd', 'dairy', 'bowl', 150, 97, 9, 3.9, 5, 0],

  // ── Eggs, meat & fish ──
  ['egg-boiled', 'Egg, boiled', 'muttai anda whole egg', 'protein', 'piece', 50, 155, 12.6, 1.1, 10.6, 0],
  ['egg-white', 'Egg white, boiled', 'muttai vellai', 'protein', 'piece', 33, 52, 10.9, 0.7, 0.2, 0],
  ['omelette', 'Omelette', 'omlet anda bhurji', 'protein', 'piece', 120, 154, 10.6, 0.6, 12, 0],
  ['chicken-breast', 'Chicken breast, cooked', 'kozhi grilled chicken', 'protein', 'g', 100, 165, 31, 0, 3.6, 0],
  ['chicken-fry', 'Chicken fry / chettinad dry', 'chicken varuval chicken 65', 'protein', 'g', 100, 245, 22, 6, 14.5, 0.5],
  ['fish-grilled', 'Fish, grilled / steamed (lean)', 'meen grilled fish', 'protein', 'g', 100, 105, 23, 0, 1.5, 0],
  ['fish-fry', 'Fish fry', 'meen varuval', 'protein', 'piece', 80, 220, 22, 5, 12.5, 0.3],
  ['prawns', 'Prawns, cooked', 'eral shrimp jhinga', 'protein', 'g', 100, 99, 24, 0.2, 0.3, 0],
  ['mutton-cooked', 'Mutton, cooked (lean)', 'goat meat aattu kari', 'protein', 'g', 100, 143, 27, 0, 3, 0],

  // ── Vegetables (raw unless stated) ──
  ['potato-boiled', 'Potato, boiled', 'urulaikizhangu aloo', 'vegetables', 'piece', 150, 87, 1.9, 20.1, 0.1, 1.8],
  ['sweet-potato-boiled', 'Sweet potato, boiled', 'sakkaravalli kizhangu shakarkandi', 'vegetables', 'piece', 130, 76, 1.4, 17.7, 0.1, 2.5],
  ['spinach', 'Spinach', 'keerai palak', 'vegetables', 'cup', 30, 23, 2.9, 3.6, 0.4, 2.2],
  ['tomato', 'Tomato', 'thakkali tamatar', 'vegetables', 'piece', 120, 18, 0.9, 3.9, 0.2, 1.2],
  ['onion', 'Onion', 'vengayam pyaz', 'vegetables', 'piece', 110, 40, 1.1, 9.3, 0.1, 1.7],
  ['cucumber', 'Cucumber', 'vellarikai kheera', 'vegetables', 'piece', 200, 15, 0.7, 3.6, 0.1, 0.5],
  ['carrot', 'Carrot', 'gajar', 'vegetables', 'piece', 60, 41, 0.9, 9.6, 0.2, 2.8],
  ['okra', 'Okra', 'vendakkai bhindi ladies finger', 'vegetables', 'cup', 100, 33, 1.9, 7.5, 0.2, 3.2],
  ['cabbage', 'Cabbage', 'muttaikose patta gobhi', 'vegetables', 'cup', 90, 25, 1.3, 5.8, 0.1, 2.5],
  ['cauliflower', 'Cauliflower', 'gobi phool gobhi', 'vegetables', 'cup', 100, 25, 1.9, 5, 0.3, 2],
  ['beans-green', 'Green beans', 'beans french beans', 'vegetables', 'cup', 100, 31, 1.8, 7, 0.2, 2.7],
  ['brinjal', 'Brinjal', 'kathirikai baingan eggplant', 'vegetables', 'cup', 80, 25, 1, 5.9, 0.2, 3],
  ['salad-green', 'Green salad (cucumber, tomato, onion)', 'salad kachumber', 'vegetables', 'bowl', 150, 22, 0.9, 4.6, 0.1, 1.2],

  // ── Fruits (raw) ──
  ['banana', 'Banana', 'vazhaipazham kela', 'fruits', 'piece', 120, 89, 1.1, 22.8, 0.3, 2.6],
  ['apple', 'Apple', 'seb', 'fruits', 'piece', 180, 52, 0.3, 13.8, 0.2, 2.4],
  ['mango', 'Mango', 'maambazham aam', 'fruits', 'cup', 165, 60, 0.8, 15, 0.4, 1.6],
  ['papaya', 'Papaya', 'pappali papita', 'fruits', 'cup', 145, 43, 0.5, 10.8, 0.3, 1.7],
  ['guava', 'Guava', 'koyya amrood', 'fruits', 'piece', 100, 68, 2.6, 14.3, 1, 5.4],
  ['orange', 'Orange', 'orangu santra', 'fruits', 'piece', 130, 47, 0.9, 11.8, 0.1, 2.4],
  ['watermelon', 'Watermelon', 'tharbusani tarbooz', 'fruits', 'cup', 150, 30, 0.6, 7.6, 0.2, 0.4],
  ['grapes', 'Grapes', 'thiratchai angoor', 'fruits', 'cup', 150, 69, 0.7, 18.1, 0.2, 0.9],
  ['pomegranate', 'Pomegranate seeds', 'mathulai anar', 'fruits', 'cup', 90, 83, 1.7, 18.7, 1.2, 4],
  ['pineapple', 'Pineapple', 'annasi ananas', 'fruits', 'cup', 165, 50, 0.5, 13.1, 0.1, 1.4],
  ['sapota', 'Sapota', 'chikoo sapodilla', 'fruits', 'piece', 100, 83, 0.4, 20, 1.1, 5.3],
  ['jackfruit', 'Jackfruit', 'palapazham kathal', 'fruits', 'cup', 150, 95, 1.7, 23.2, 0.6, 1.5],
  ['dates', 'Dates', 'pericham pazham khajur', 'fruits', 'piece', 8, 282, 2.5, 75, 0.4, 8],

  // ── Nuts & seeds ──
  ['almonds', 'Almonds', 'badam', 'nuts', 'handful', 28, 579, 21.2, 21.6, 49.9, 12.5],
  ['peanuts', 'Peanuts, raw', 'verkadalai groundnut moongphali', 'nuts', 'handful', 30, 567, 25.8, 16.1, 49.2, 8.5],
  ['roasted-chana', 'Roasted chana', 'pottukadalai bhuna chana roasted gram', 'nuts', 'handful', 30, 369, 20.5, 58, 5, 16],
  ['cashews', 'Cashews', 'mundhiri kaju', 'nuts', 'handful', 28, 553, 18.2, 30.2, 43.9, 3.3],
  ['walnuts', 'Walnuts', 'akhrot', 'nuts', 'handful', 28, 654, 15.2, 13.7, 65.2, 6.7],
  ['coconut-fresh', 'Coconut, fresh grated', 'thengai nariyal', 'nuts', 'tbsp', 10, 354, 3.3, 15.2, 33.5, 9],
  ['peanut-butter', 'Peanut butter', '', 'nuts', 'tbsp', 16, 588, 25, 20, 50, 6],
  ['chia-seeds', 'Chia seeds', 'sabja', 'nuts', 'tbsp', 12, 486, 16.5, 42.1, 30.7, 34.4],
  ['flax-seeds', 'Flax seeds', 'aali vithai alsi', 'nuts', 'tbsp', 10, 534, 18.3, 28.9, 42.2, 27.3],

  // ── Snacks & sweets ──
  ['samosa', 'Samosa', 'samoosa', 'snacks', 'piece', 80, 264, 4.5, 30, 14, 2.5],
  ['bajji', 'Bajji / pakora', 'bonda pakoda bhajji', 'snacks', 'piece', 25, 298, 6, 28, 18, 3],
  ['murukku', 'Murukku', 'chakli', 'snacks', 'serving', 30, 517, 9, 55, 29, 4],
  ['gulab-jamun', 'Gulab jamun', 'jamun', 'snacks', 'piece', 40, 332, 5, 50, 12.5, 0.5],
  ['payasam', 'Payasam / kheer', 'kheer pal payasam semiya payasam', 'snacks', 'bowl', 150, 139, 3.5, 20, 5, 0.3],
  ['besan-laddu', 'Besan laddu', 'laddoo', 'snacks', 'piece', 40, 469, 9, 52, 25, 2.5],
  ['marie-biscuit', 'Marie biscuit', 'biscuit', 'snacks', 'piece', 7, 431, 7, 76, 11, 2],
  ['dark-chocolate', 'Dark chocolate (70%)', 'chocolate', 'snacks', 'g', 20, 598, 7.8, 45.9, 42.6, 10.9],

  // ── Beverages (as served) ──
  ['tea-milk-sugar', 'Tea with milk & sugar', 'chai masala chai tea', 'beverages', 'cup', 150, 50, 1.5, 7.5, 1.5, 0],
  ['coffee-milk-sugar', 'Filter coffee with milk & sugar', 'kaapi coffee', 'beverages', 'cup', 150, 54, 1.5, 8, 1.8, 0],
  ['black-coffee', 'Black coffee, no sugar', 'coffee', 'beverages', 'cup', 150, 2, 0.3, 0, 0, 0],
  ['coconut-water', 'Tender coconut water', 'elaneer nariyal pani', 'beverages', 'glass', 250, 19, 0.7, 3.7, 0.2, 1.1],
  ['lime-juice-sugar', 'Lime juice with sugar', 'nimbu pani lemonade', 'beverages', 'glass', 250, 40, 0.1, 10.2, 0, 0.1],

  // ── Oils, fats & sugars ──
  ['oil-vegetable', 'Cooking oil', 'ennai tel sunflower oil groundnut oil', 'fats_sugars', 'tsp', 5, 884, 0, 0, 100, 0],
  ['ghee', 'Ghee', 'nei', 'fats_sugars', 'tsp', 5, 898, 0, 0, 99.8, 0],
  ['butter', 'Butter', 'vennai makkhan', 'fats_sugars', 'tsp', 5, 717, 0.9, 0.1, 81.1, 0],
  ['sugar', 'Sugar', 'sakkarai cheeni', 'fats_sugars', 'tsp', 4, 387, 0, 100, 0, 0],
  ['jaggery', 'Jaggery', 'vellam gur', 'fats_sugars', 'tbsp', 10, 383, 0.4, 98, 0.1, 0],
  ['honey', 'Honey', 'then shahad', 'fats_sugars', 'tsp', 7, 304, 0.3, 82.4, 0, 0.2],
];

/** Bump when SEED_FOODS / SEED_CATEGORIES change, so installed apps re-sync. */
export const FOOD_SEED_VERSION = 1;
