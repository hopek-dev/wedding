-- Gift registry additions (lighting and bathroom): 11 gifts from John Lewis and Dunelm.
-- Prices, stock and photos were read from each product page on 5 December 2026; they can change.
-- Run once in the Supabase SQL editor. Safe to re-run: a gift whose link is already listed is skipped.
-- Existing gifts are not changed or removed.
insert into registry_items (sort_order, title, url, image_url, price_text, store, note, quantity)
select (select coalesce(max(sort_order), 0) from registry_items) + v.pos,
       v.title, v.url, v.image_url, v.price_text, v.store, v.note, v.quantity
from (values
  (1, 'Blake pleated ceiling shade, 55cm', 'https://www.johnlewis.com/john-lewis-blake-pleat-easy-fit-pendant-ceiling-shade-55cm-marshmallow/p114910104', 'https://media.johnlewiscontent.com/i/JohnLewis/114909288?$rsp-pdp-port-320$', '£120.00', 'John Lewis', 'For our ceiling lights.', 1),
  (2, 'Lisbeth fabric ceiling shade, 50cm', 'https://www.johnlewis.com/john-lewis-lisbeth-easy-to-fit-ceiling-shade/lichen/p3278672', 'https://media.johnlewiscontent.com/i/JohnLewis/003767438alt1?$rsp-pdp-port-320$', '£90.00', 'John Lewis', 'For our ceiling lights.', 1),
  (3, 'Melrose mottled glass ceiling shade', 'https://www.dunelm.com/product/melrose-easy-fit-pendant-shade-1000254104', 'https://images.dunelm.com/30921795.jpg?$standardplayerdefault$&img404=noimagedefault', '£25.00', 'Dunelm', 'For our ceiling lights.', 3),
  (4, 'Cecilie crystal ceiling shade', 'https://www.dunelm.com/product/cecilie-easy-fit-pendant-shade-1000195737', 'https://images.dunelm.com/30752908.jpg?$standardplayerdefault$&img404=noimagedefault', '£55.00', 'Dunelm', 'For our ceiling lights.', 1),
  (5, 'Lowen oak bar pendant light', 'https://www.johnlewis.com/john-lewis-lowen-bar-pendant-ceiling-light-oak/p114894364', 'https://media.johnlewiscontent.com/i/JohnLewis/114852531?$rsp-pdp-port-320$', '£250.00', 'John Lewis', 'For over the dining table.', 1),
  (6, 'Baldwin 3 pendant dining bar light, antique brass', 'https://www.johnlewis.com/john-lewis-baldwin-3-pendant-over-diner-bar-ceiling-light-antique-brass/p114910098', 'https://media.johnlewiscontent.com/i/JohnLewis/114909279?$rsp-pdp-port-320$', '£220.00', 'John Lewis', 'For over the dining table.', 1),
  (7, 'Harnell 3 light dining bar light', 'https://www.dunelm.com/product/harnell-3-light-adjustable-diner-ceiling-light-1000291482', 'https://images.dunelm.com/31035866.jpg?$standardplayerdefault$&img404=noimagedefault', '£119.00', 'Dunelm', 'For over the dining table.', 1),
  (8, 'Mirrored bathroom cabinet, 70 x 50cm', 'https://www.johnlewis.com/john-lewis-mirrored-bathroom-cabinet/p113160259', 'https://media.johnlewiscontent.com/i/JohnLewis/113073824?$rsp-pdp-port-320$', '£480.00', 'John Lewis', 'For the bathroom.', 1),
  (9, 'Single mirrored bathroom cabinet', 'https://www.johnlewis.com/john-lewis-single-mirror-sided-bathroom-cabinet/p5155566', 'https://media.johnlewiscontent.com/i/JohnLewis/239050693?$rsp-pdp-port-320$', '£220.00', 'John Lewis', 'For the bathroom.', 1),
  (10, 'Fulton mirrored bathroom cabinet', 'https://www.dunelm.com/product/fulton-bathroom-mirror-wall-cabinet-1000268871', 'https://images.dunelm.com/31028445.jpg?$standardplayerdefault$&img404=noimagedefault', '£89.00', 'Dunelm', 'For the bathroom.', 1),
  (11, 'Zia arched mirror bathroom cabinet', 'https://www.dunelm.com/product/zia-arched-mirror-wall-cabinet-1000254341', 'https://images.dunelm.com/30930089.jpg?$standardplayerdefault$&img404=noimagedefault', '£79.00', 'Dunelm', 'For the bathroom.', 1)
) as v(pos, title, url, image_url, price_text, store, note, quantity)
where not exists (select 1 from registry_items r where r.url = v.url)
order by v.pos;
