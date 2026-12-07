-- Final Meal now imports places from Overture Maps instead of Foursquare, so the
-- place source 'fsq' is renamed 'overture'. No fsq rows ever existed, so nothing is migrated.
-- The check constraint on public.places refers to the enum value by OID, so it follows the rename.
alter type public.place_source rename value 'fsq' to 'overture';
