create index if not exists drinks_category_id_idx on drinks(category_id);
create index if not exists drinks_created_by_idx on drinks(created_by);
create index if not exists ratings_drink_id_idx on ratings(drink_id);
create index if not exists ratings_user_id_idx on ratings(user_id);
create unique index if not exists categories_name_unique_idx on categories(lower(name));
