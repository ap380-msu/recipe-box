-- Family Recipe Box: the family list, plus the recipes and note moved over from the Google Sheet on Dec 25, 2026.
-- Before you tap Run, put your email and your wife's in the first lines, in place of the two example addresses.

insert into public.family (email) values
  ('you@example.com'),
  ('wife@example.com')
on conflict (email) do nothing;

insert into public.recipes (id, name, blurb, category, source, source_url, oven, time, serves, makes, ingredients, steps, card_note, batch_title, batch_ingredients, batch_steps, added_by, created_at) values
  ('chex-mix', 'Homemade Chex Mix', 'Oven-toasted party snack mix with extra garlic', 'Snacks & Appetizers', 'The Kitchn', 'https://www.thekitchn.com/chex-mix-recipe-23022715', '250°F', '55–60 min', '8 to 10', '15 cups', '8 tbsp | unsalted butter (1 stick), melted
2 tbsp | Worcestershire sauce
2 tsp | seasoned salt, such as Lawry''s
1½ tsp | garlic powder
1 tsp | onion powder
2 cups | bagel chips
4½ cups | Rice Chex cereal
4½ cups | Wheat Chex cereal
3 cups | mini pretzel twists
1 cup | roasted, salted peanuts', 'Heat the oven to 250°F and line 2 rimmed baking sheets with parchment.
Whisk the melted butter, Worcestershire, seasoned salt, garlic powder and onion powder in a medium bowl.
Put the bagel chips in a large bowl and crush them by hand into bite-size pieces. Add both Chex cereals, the pretzels and the peanuts, and toss.
Pour half the butter mixture over and toss gently. Add the rest and toss again until everything is coated.
Spread the mix on the 2 sheets. Bake 45 to 50 minutes, stirring every 15 minutes, until lightly browned and crisp.
Let it cool 10 minutes on the sheets. Once cool, it keeps for weeks in an airtight container.', null, null, null, null, 'Recipe Box sheet', '2026-12-24 12:00:00-05'),
  ('popovers', 'Popovers', 'Puffy, eggy rolls from the family recipe card', 'Breads', 'Family recipe card', null, '475°F, then 350°F', '40–45 min', null, null, '3 | eggs
1 cup | milk
1 cup | flour
½ tsp | salt
1 tbsp | shortening', 'Bake at 475°F for 15 minutes.
Lower the oven to 350°F and bake 25 to 30 minutes more.', 'The flour and salt amounts for the single batch were read from a worn spot on the card.', 'Double batch', '6 | eggs
2 cups | milk
2 cups | flour
1 tsp | salt
1 tbsp | oil', 'Bake at 425°F for 15 minutes, until brown and firm.
Lower the oven to 350°F and bake 15 minutes more.', 'Recipe Box sheet', '2026-12-24 12:00:00-05'),
  ('grandma-peterson-oatmeal-cookies', 'Grandma Peterson''s Oatmeal Cookies', 'Old-fashioned oatmeal drop cookies from Grandma''s card', 'Desserts', 'Grandma Peterson''s recipe card', null, null, null, null, null, '2 cups | shortening (part butter, part oleo)
2 cups | sugar
1 | egg
2 cups | flour
1 tsp | baking soda
¼ tsp | salt
4 cups | old-fashioned oatmeal', 'Cream the shortening and sugar.
Add the egg.
Add the dry ingredients.
Add the oatmeal and mix well.
Drop by teaspoonfuls onto an ungreased sheet.', 'The card is marked "over" at the bottom, so the baking temperature and time may be on the back.', null, null, null, 'Recipe Box sheet', '2026-12-24 12:00:00-05'),
  ('grandma-georgean-gingersnaps', 'Grandma Georgean''s Gingersnaps', 'Sugar-rolled gingersnaps half-dipped in white chocolate', 'Desserts', 'Joy Tranel, Chicago Tribune winner, via Copy Me That', 'https://www.copymethat.com/r/kEdJqpiSn/grandma-georgeans-gingersnaps/', '350°F', '30 min prep, 10 min bake', null, '42 cookies', '1½ cups | vegetable oil
2 | large eggs
½ cup | molasses
2 cups | sugar, plus more for rolling
4 cups | flour
4 tsp | baking soda
1 tbsp | ground ginger
2 tbsp | cinnamon
1 tsp | salt
12 oz | white chocolate chips or white almond bark', 'Heat the oven to 350°F and line baking sheets with parchment.
Mix everything except the white chocolate with a wooden spoon or your hands. No need to mix wet and dry separately.
Roll the dough into balls of about 1½ tablespoons, then roll each ball in sugar.
Space the balls apart on the sheets so they can spread.
Bake about 10 minutes, until golden brown, then cool on a rack.
Melt the white chocolate or almond bark in the microwave in 30-second bursts, or over simmering water.
Dip half of each cookie in the melted coating and set on wax or parchment paper to harden.', null, null, null, null, 'Recipe Box sheet', '2026-12-24 12:00:00-05'),
  ('pizza-dough', 'Pizza Dough', 'Simple dough for two 10-inch pizzas', 'Breads', 'Emma Christensen, The Kitchn', 'https://www.thekitchn.com/how-to-make-pizza-dough-recipe-221367', '500°F or hotter', '1–1½ hr rise, 5–10 min bake', null, 'About 1 lb dough (two 10-inch pizzas)', '1 tsp | active-dry yeast
¾ cup | lukewarm water (not hot)
2 cups | all-purpose flour, plus more if needed
1½ tsp | salt', 'Dissolve the yeast in the lukewarm water.
Stir in the flour and salt until a shaggy dough forms.
Knead 5 to 8 minutes, by hand or with a dough hook, until smooth, slightly tacky and springy. Add flour a tablespoon at a time only if it sticks badly.
Bake right away for a thin, cracker-like crust, let it rise until doubled (1 to 1½ hours), or refrigerate it for up to 3 days.
Heat the oven as hot as it goes, at least 500°F, with a baking stone or upside-down sheet pan in the bottom third. Let chilled dough warm on the counter first.
Shape half the dough into a 10-inch round on a floured peel or parchment, and top with about ¼ cup sauce, cheese and a few toppings.
Bake 5 to 10 minutes, until the cheese melts and the crust is golden with some charring.
Let it cool briefly, then bake the second pizza.', 'A day or two in the fridge improves flavor. Dough freezes up to 3 months; thaw in the fridge at least 12 hours. Keep toppings light so it doesn''t get soggy.', null, null, null, 'Recipe Box sheet', '2026-12-24 12:00:00-05'),
  ('instant-pot-rotisserie-chicken', 'Instant Pot Rotisserie Chicken', 'Whole spice-rubbed chicken, browned and pressure cooked', 'Mains', 'Chungah, Damn Delicious', 'https://damndelicious.net/2019/01/15/instant-pot-rotisserie-chicken/', null, '1 hr 25 min', '6', null, '2 tsp | kosher salt
1 tsp | freshly ground black pepper
2 tsp | dried thyme
1½ tsp | paprika
1 tsp | dried oregano
1 tsp | onion powder
½ tsp | garlic powder
1 (4-pound) | whole roasting chicken
1 | lemon, halved
2 tbsp | canola oil
1 cup | chicken stock (low-sodium)', 'Mix the salt, pepper, thyme, paprika, oregano, onion powder and garlic powder in a small bowl.
Remove the giblets and excess fat, and pat the chicken very dry. Season it inside and out with the spice mix, then stuff the cavity with the lemon halves.
Set a 6-quart Instant Pot to high sauté. Add the oil and the chicken breast side down, and brown 4 to 5 minutes. Flip and cook about 4 minutes more, then set the chicken aside.
Put the metal trivet in the pot, add the stock and set the chicken on the trivet.
Cook on Manual, High pressure, for 28 minutes.
Let the pressure release naturally, 20 to 30 minutes.
Rest the chicken 10 to 15 minutes before serving.', 'Check that the thickest part of the thigh reaches 165°F. Natural release keeps it moist. For crispier skin, broil 3 to 5 minutes, watching closely. Save the bones for stock.', null, null, null, 'Recipe Box sheet', '2026-12-24 12:00:00-05')
on conflict (id) do nothing;

insert into public.notes (recipe_id, note, cooked_at, name, added_by, created_at)
select 'chex-mix', 'Doubled the butter and spices and still could have done more.', '2026-12-24 11:00:00-05', null, 'Recipe Box sheet', '2026-12-24 12:00:00-05'
where not exists (select 1 from public.notes where recipe_id = 'chex-mix' and note like 'Doubled the butter%');
