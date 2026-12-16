-- Migration 0007: load BITIPS_DATASET into the live catalog.
-- New dataset destinations 38-55 are remapped to 138-155 and transport 10-14 to 110-114
-- (live rows already use IDs 44-49 and 10-11). Unknown prices stay NULL, so cost columns become nullable.
ALTER TABLE public.activity ALTER COLUMN "ActivityCost" DROP NOT NULL;
ALTER TABLE public.transport_option ALTER COLUMN "Fare" DROP NOT NULL;

INSERT INTO public.negros_occidental_lgu ("LguID","Province","CityMunicipality","LguType","DistrictArea") OVERRIDING SYSTEM VALUE VALUES
(1,'Negros Occidental','Bacolod City','Highly Urbanized City','Bacolod Metro'),
(2,'Negros Occidental','Silay City','Component City','3rd District'),
(3,'Negros Occidental','Talisay City','Component City','3rd District'),
(4,'Negros Occidental','Murcia','Municipality','3rd District'),
(5,'Negros Occidental','Don Salvador Benedicto','Municipality','1st District'),
(6,'Negros Occidental','Bago City','Component City','4th District'),
(7,'Negros Occidental','La Carlota City','Component City','4th District'),
(8,'Negros Occidental','Victorias City','Component City','3rd District'),
(9,'Negros Occidental','San Carlos City','Component City','1st District'),
(10,'Negros Occidental','Sagay City','Component City','2nd District'),
(11,'Negros Occidental','Cadiz City','Component City','2nd District'),
(12,'Negros Occidental','Sipalay City','Component City','6th District'),
(13,'Negros Occidental','Kabankalan City','Component City','6th District'),
(14,'Negros Occidental','Cauayan','Municipality','6th District'),
(15,'Negros Occidental','Hinoba-an','Municipality','6th District'),
(16,'Negros Occidental','Pulupandan','Municipality','4th District'),
(17,'Negros Occidental','Valladolid','Municipality','4th District'),
(18,'Negros Occidental','Hinigaran','Municipality','5th District'),
(19,'Negros Occidental','Himamaylan City','Component City','5th District'),
(20,'Negros Occidental','Ilog','Municipality','6th District'),
(21,'Negros Occidental','Isabela','Municipality','5th District'),
(22,'Negros Occidental','Moises Padilla','Municipality','5th District'),
(23,'Negros Occidental','Pontevedra','Municipality','4th District'),
(24,'Negros Occidental','Binalbagan','Municipality','5th District'),
(25,'Negros Occidental','E.B. Magalona','Municipality','3rd District'),
(26,'Negros Occidental','Manapla','Municipality','2nd District'),
(27,'Negros Occidental','Toboso','Municipality','1st District'),
(28,'Negros Occidental','Calatrava','Municipality','1st District'),
(29,'Negros Occidental','Candoni','Municipality','6th District')
ON CONFLICT ("LguID") DO NOTHING;
INSERT INTO public.budget_category ("BudgetCategoryID","CategoryCode","CategoryName","Description") OVERRIDING SYSTEM VALUE VALUES ('1','BUDGET','Budget-Friendly','Lowest-cost verified catalog options'),('2','MODERATE','Mid-Range','Balanced comfort and cost'),('3','PREMIUM','High-End','Premium resorts, fine dining, and private transport') ON CONFLICT DO NOTHING;
INSERT INTO public.destination ("DestinationID","DestinationName","Country","Province","Region","City","SpecificLocation","ParentDestinationID","Description","Latitude","Longitude","Status","Accessibility","RecordOrigin","Source","VerificationStatus","IsSynthetic") OVERRIDING SYSTEM VALUE VALUES
('138','Don Salvador Benedicto','Philippines','Negros Occidental','DSB Highlands','Don Salvador Benedicto','Brgy. Igmaya-an',NULL,'Summer Capital of Negros Occidental (main destination)','10.5436','123.2261','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('139','Malatan-og Falls Viewdeck','Philippines','Negros Occidental','DSB Highlands','Don Salvador Benedicto','Brgy. Kumaliskis','138','Scenic highway viewdeck overlooking Malatan-og Falls','10.548','123.218','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('140','Sipalay City','Philippines','Negros Occidental','Southern Negros','Sipalay City','Poblacion',NULL,'Coastal diving and beach hub (main destination)','9.752','122.404','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('141','Sugar Beach Sipalay','Philippines','Negros Occidental','Southern Negros','Sipalay City','Brgy. Nauhang','140','White-sand beach accessible by boat or coastal trail','9.766','122.393','Active','Boat','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('142','Punta Ballo Beach','Philippines','Negros Occidental','Southern Negros','Sipalay City','Brgy. 4','140','Diving and snorkeling beach cove','9.736','122.395','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('143','Tinagong Dagat','Philippines','Negros Occidental','Southern Negros','Sipalay City','Brgy. 4','140','Hidden sea lagoon with limestone islets','9.731','122.398','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('144','Sagay Marine Reserve','Philippines','Negros Occidental','Northern Negros','Sagay City','Old Sagay',NULL,'Protected marine sanctuary and Carbin Reef jump-off (main destination)','10.946','123.424','Active','Boat','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('145','Carbin Reef','Philippines','Negros Occidental','Northern Negros','Sagay City','Sagay Marine Reserve','144','Tongue-shaped white sandbar in Sagay Marine Reserve','10.985','123.462','Active','Boat','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('146','Bago City','Philippines','Negros Occidental','Central Negros','Bago City','Poblacion',NULL,'Home of Buenos Aires Mountain Resort and heritage sites (main destination)','10.538','122.838','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('147','Buenos Aires Mountain Resort','Philippines','Negros Occidental','Central Negros','Bago City','Brgy. Ilijan','146','Mountain resort and springs in Bago City','10.464','123.025','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('148','Bantayan Park','Philippines','Negros Occidental','Central Negros','Bago City','Poblacion','146','Historic riverside park in Bago City','10.539','122.835','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('149','San Carlos City','Philippines','Negros Occidental','Eastern Negros','San Carlos City','Poblacion',NULL,'Eastern gateway city and Sipaway Island jump-off (main destination)','10.493','123.421','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('150','Sipaway Island','Philippines','Negros Occidental','Eastern Negros','San Carlos City','Brgy. Ermita','149','Island getaway off San Carlos City','10.478','123.452','Active','Boat','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('151','Victorias City','Philippines','Negros Occidental','Northern Negros','Victorias City','Poblacion',NULL,'Home of the Church of the Angry Christ (main destination)','10.9','123.072','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('152','St. Joseph the Worker Chapel','Philippines','Negros Occidental','Northern Negros','Victorias City','Vicmico Compound','151','Famous chapel featuring the Angry Christ mural','10.892','123.063','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('153','Danjugan Island','Philippines','Negros Occidental','Southern Negros','Cauayan','Brgy. Bulata',NULL,'Protected marine and wildlife sanctuary in Cauayan','9.873','122.378','Active','Boat','Verified','PRRCFI / Negros Occidental Tourism','Verified','False'),
('154','Mag-aso Falls','Philippines','Negros Occidental','Southern Negros','Kabankalan City','Brgy. Oringao',NULL,'Popular waterfalls and eco-park in Kabankalan City','9.956','122.893','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('155','Balay ni Tana Dicang','Philippines','Negros Occidental','Bacolod Metro','Talisay City','Rizal St',NULL,'Restored ancestral heritage house in Talisay City','10.736','122.966','Active','Road','Verified','Negros Occidental Provincial Tourism','Verified','False')
ON CONFLICT DO NOTHING;
UPDATE public.destination x SET "Province"=v."Province","SpecificLocation"=v."SpecificLocation","ParentDestinationID"=v."ParentDestinationID"::bigint,"RecordOrigin"=v."RecordOrigin","Source"=v."Source","VerificationStatus"=v."VerificationStatus" FROM (VALUES
('1','Negros Occidental','City Center',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('2','Negros Occidental','Rizal St','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('3','Negros Occidental','Araneta St','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('4','Negros Occidental','Lacson St','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('5','Negros Occidental','Gatuslao St','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('6','Negros Occidental','Mandalagan','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('7','Negros Occidental','Libertad','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('8','Negros Occidental','Brgy. Zone 15',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('9','Negros Occidental','Brgy. Cabatangan',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('10','Negros Occidental','Brgy. Cadiz Viejo',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('11','Negros Occidental','Lacson St','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('12','Negros Occidental','Libertad','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('13','Negros Occidental','Downtown','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('14','Negros Occidental','Bacolod','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('15','Negros Occidental','Reclamation Area','1','Verified','Existing BITIPS Pilot Catalog','Verified'),
('16','Negros Occidental','Reclamation Area','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('17','Negros Occidental','Downtown','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('18','Negros Occidental','Downtown','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('19','Negros Occidental','Bacolod','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('20','Negros Occidental','Coastal','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('21','Negros Occidental','Coastal','1','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('22','Negros Occidental','Poblacion',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('23','Negros Occidental','Cinco de Noviembre St','22','Verified','Existing BITIPS Pilot Catalog','Verified'),
('24','Negros Occidental','Silay','22','Verified','Existing BITIPS Pilot Catalog','Verified'),
('25','Negros Occidental','Rizal St','22','Verified','Existing BITIPS Pilot Catalog','Verified'),
('26','Negros Occidental','Rizal St','22','Verified','Existing BITIPS Pilot Catalog','Verified'),
('27','Negros Occidental','Silay','22','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('28','Negros Occidental','Silay','22','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('29','Negros Occidental','Silay','22','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('30','Negros Occidental','Brgy. Minoyan',NULL,'Verified','Existing BITIPS Pilot Catalog','Verified'),
('31','Negros Occidental','Mambukal','30','Verified','Existing BITIPS Pilot Catalog','Verified'),
('32','Negros Occidental','Mambukal','30','Verified','Existing BITIPS Pilot Catalog','Verified'),
('33','Negros Occidental','Mambukal','30','Verified','Existing BITIPS Pilot Catalog','Verified'),
('34','Negros Occidental','Mambukal','30','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('35','Negros Occidental','Mambukal','30','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('36','Negros Occidental','Mambukal','30','Estimated','Existing BITIPS Pilot Catalog','Pending')
) v("DestinationID","Province","SpecificLocation","ParentDestinationID","RecordOrigin","Source","VerificationStatus") WHERE x."DestinationID"=v."DestinationID"::bigint;
INSERT INTO public.activity ("ActivityID","DestinationID","ActivityName","ActivityType","Description","Duration","ActivityCost","PricingBasis","OpeningTime","ClosingTime","AvailabilityStatus","DataStatus","RecordOrigin","Source","VerificationStatus","IsSynthetic") OVERRIDING SYSTEM VALUE VALUES
('18','139','Malatan-og Falls Viewdeck Stop','Nature','Scenic highland stop along DSB highway.','45','0','Per Person','06:00','18:00','Available','Estimated','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('19','141','Sugar Beach Swimming & Kayaking','Coastal','Beach day and coastal relaxation in Sipalay.','240',NULL,'Per Person','07:00','17:00','Available','Estimated','Unverified','Negros Occidental Provincial Tourism','Unverified','False'),
('20','142','Punta Ballo Snorkeling','Coastal','Snorkeling along Punta Ballo coral reef.','180',NULL,'Per Person','08:00','16:00','Available','Estimated','Unverified','Negros Occidental Provincial Tourism','Unverified','False'),
('21','145','Carbin Reef Sandbar Excursion','Coastal','Boat excursion to Carbin Reef Marine Sanctuary.','240',NULL,'Per Group','07:00','16:00','Available','Estimated','Unverified','Sagay Marine Reserve','Unverified','False'),
('22','147','Buenos Aires Mountain Springs','Nature','Pool and mountain resort visit in Bago City.','180',NULL,'Per Person','08:00','17:00','Available','Estimated','Unverified','Negros Occidental Provincial Tourism','Unverified','False'),
('23','152','Angry Christ Chapel Visit','Heritage','Visit St. Joseph the Worker Chapel in Victorias City.','60','0','Per Person','07:00','17:00','Available','Admin-Maintained','Verified','Negros Occidental Provincial Tourism','Verified','False'),
('24','153','Danjugan Island Eco-Tour','Nature','Guided wildlife and marine sanctuary tour.','300',NULL,'Per Person','07:00','16:00','Available','Estimated','Unverified','PRRCFI','Unverified','False'),
('25','154','Mag-aso Falls Visit','Nature','Waterfall sightseeing and nature walk in Kabankalan.','150',NULL,'Per Person','07:00','17:00','Available','Estimated','Unverified','Negros Occidental Provincial Tourism','Unverified','False')
ON CONFLICT DO NOTHING;
UPDATE public.activity x SET "PricingBasis"=v."PricingBasis","RecordOrigin"=v."RecordOrigin","Source"=v."Source","VerificationStatus"=v."VerificationStatus" FROM (VALUES
('1','Per Person','Verified','Existing BITIPS Pilot Catalog','Verified'),
('2','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('3','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('4','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('5','Per Person','Verified','Existing BITIPS Pilot Catalog','Verified'),
('6','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('7','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('8','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('9','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('10','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('11','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('12','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('13','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('14','Per Person','Verified','Existing BITIPS Pilot Catalog','Verified'),
('15','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('16','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('17','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending')
) v("ActivityID","PricingBasis","RecordOrigin","Source","VerificationStatus") WHERE x."ActivityID"=v."ActivityID"::bigint;
UPDATE public.accommodation x SET "PricingBasis"=v."PricingBasis","RecordOrigin"=v."RecordOrigin","Source"=v."Source","VerificationStatus"=v."VerificationStatus" FROM (VALUES
('1','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('2','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('3','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('4','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('5','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('6','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('7','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('8','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('9','Per Room Per Night','Estimated','Existing BITIPS Pilot Catalog','Pending')
) v("AccommodationID","PricingBasis","RecordOrigin","Source","VerificationStatus") WHERE x."AccommodationID"=v."AccommodationID"::bigint;
UPDATE public.meal_option x SET "PricingBasis"=v."PricingBasis","RecordOrigin"=v."RecordOrigin","Source"=v."Source","VerificationStatus"=v."VerificationStatus" FROM (VALUES
('1','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('2','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('3','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('4','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('5','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('6','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('7','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('8','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('9','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('10','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('11','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('12','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('13','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('14','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('15','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('16','Per Person Per Meal','Estimated','Existing BITIPS Pilot Catalog','Pending')
) v("MealID","PricingBasis","RecordOrigin","Source","VerificationStatus") WHERE x."MealID"=v."MealID"::bigint;
INSERT INTO public.transport_option ("TransportID","DestinationID","TransportLevel","TransportType","ProviderName","RouteDescription","OriginCity","DestinationCity","BoardingLocation","DropoffLocation","TerminalName","EstimatedDuration","Fare","FareBasis","PassengerCapacity","LuggageCapacity","Transfers","ScheduleInfo","BookingInfo","AccessibilityInfo","AvailabilityStatus","DataStatus","RecordOrigin","Source","VerificationStatus","IsSynthetic") OVERRIDING SYSTEM VALUE VALUES
('110','1','Inter-City','Ceres Bus','Vallacar Transit (Ceres Liner)','Bacolod Northbound Terminal to Silay City','Bacolod City','Silay City','Bacolod Northbound Terminal','Silay Public Plaza','Bacolod Northbound Terminal','30',NULL,'Per Person','45','Under-bus luggage bay','0','Frequent daily departures','Pay onboard or at terminal',NULL,'Available','Estimated','Unverified','Provincial Bus Network','Unverified','False'),
('111','1','Inter-City','Ceres Bus','Vallacar Transit (Ceres Liner)','Bacolod Southbound Terminal to Sipalay City','Bacolod City','Sipalay City','Bacolod Southbound Terminal','Sipalay Bus Terminal','Bacolod Southbound Terminal','270',NULL,'Per Person','45','Under-bus luggage bay','0','Regular daily trips','Pay onboard or at terminal',NULL,'Available','Estimated','Unverified','Provincial Bus Network','Unverified','False'),
('112','1','Inter-City','Ceres Bus','Vallacar Transit (Ceres Liner)','Bacolod Northbound Terminal to San Carlos via DSB','Bacolod City','San Carlos City','Bacolod Northbound Terminal','San Carlos Terminal','Bacolod Northbound Terminal','180',NULL,'Per Person','45','Under-bus luggage bay','0','Regular daily trips','Pay onboard or at terminal',NULL,'Available','Estimated','Unverified','Provincial Bus Network','Unverified','False'),
('113','1','Inter-City','Van','UV Express / Public Van','Bacolod Libertad Terminal to Murcia / Mambukal','Bacolod City','Murcia','Libertad Van Terminal','Mambukal Resort Gate','Libertad Van Terminal','60',NULL,'Per Person','14','Overhead / rear rack','0','Departs when full','Terminal boarding',NULL,'Available','Estimated','Unverified','Local Van Terminal','Unverified','False'),
('114','10','Local','Boat','Lakawon Island Ferry','Cadiz Viejo Jetty to Lakawon Island','Cadiz City','Cadiz City','Cadiz Viejo Jetty','Lakawon Island Resort','Cadiz Viejo Jetty','20',NULL,'Per Person','25','Carry-on bags','0','Daytime boat trips','Jetty registration',NULL,'Available','Estimated','Unverified','Local Boat Operator','Unverified','False')
ON CONFLICT DO NOTHING;
UPDATE public.transport_option x SET "FareBasis"=v."FareBasis","RecordOrigin"=v."RecordOrigin","Source"=v."Source","VerificationStatus"=v."VerificationStatus" FROM (VALUES
('1','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('2','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('3','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('4','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('5','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('6','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('7','Per Person','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('8','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending'),
('9','Per Vehicle','Estimated','Existing BITIPS Pilot Catalog','Pending')
) v("TransportID","FareBasis","RecordOrigin","Source","VerificationStatus") WHERE x."TransportID"=v."TransportID"::bigint;
SELECT setval(pg_get_serial_sequence('public.destination','DestinationID'), GREATEST((SELECT max("DestinationID") FROM public.destination),1));
SELECT setval(pg_get_serial_sequence('public.activity','ActivityID'), GREATEST((SELECT max("ActivityID") FROM public.activity),1));
SELECT setval(pg_get_serial_sequence('public.accommodation','AccommodationID'), GREATEST((SELECT max("AccommodationID") FROM public.accommodation),1));
SELECT setval(pg_get_serial_sequence('public.meal_option','MealID'), GREATEST((SELECT max("MealID") FROM public.meal_option),1));
SELECT setval(pg_get_serial_sequence('public.transport_option','TransportID'), GREATEST((SELECT max("TransportID") FROM public.transport_option),1));
