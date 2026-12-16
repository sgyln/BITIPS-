// BITIPS catalog additions of 17 Dec 2026 (migration 0013). Edit this file, then run
//   node scripts/build-0013.mjs > supabase/migrations/0013_images_more_places_reviews.sql
//
// What is in here and where it came from:
//  * PHOTOS: file names on Wikimedia Commons, each found on its Commons file page (free licences only).
//    The app stores a 960px thumbnail and links ImageSourceURL to the file page, where the author and
//    licence are shown. No photo was invented; a listing with no matching photo has none and the app
//    shows its place's photo, then its destination's, then an icon.
//  * PLACES and ACTIVITIES: real places in the Negros Island Region (Negros Occidental, Negros Oriental,
//    Siquijor). Descriptions are written from public tourism information. Coordinates are approximate.
//  * PRICES, opening hours, and the generic eateries and inns (est: true) are the class's own estimates,
//    allowed by the course for facts that could not be found online. They are stored with
//    RecordOrigin 'Estimated', VerificationStatus 'Pending', and generic made-up businesses also have
//    IsSynthetic true, so an administrator can tell them apart.
//  * TAGS: listing_attribute codes from lib/attributes.js, so preferences (setting, atmosphere,
//    intensity, family, pets, access, diet) match these listings. Stored as 'Unverified'.

export const SOURCE_EST = "BITIPS class dataset estimate (Dec 2026)";
export const SOURCE_TOURISM = "Public tourism information, compiled by the BITIPS class (Dec 2026)";

// ---- Photos: key -> Commons file name ----
export const PHOTO = {
  bacolod: "Bacolod_City_urban_area_from_air_(Negros_Occidental;_10-19-2023).jpg",
  sanSebastian: "San_Sebastian_Cathedral_Bacolod_(Rizal_Street,_Bacolod,_Negros_Occidental;_10-31-2022).jpg",
  ruins: "The_Ruins_(Talisay,_Negros_Occidental)_2023-08-06.jpg",
  plaza: "Bacolod_Public_Plaza_Gazebo_2023-08-05.jpg",
  capitol: "Negros_Occidental_Provincial_Capitol_Park_lagoon_(Lacson_Street,_Bacolod,_Negros_Occidental;_10-21-2023).jpg",
  museum: "Negros_Museum_front_(Gatuslao,_Bacolod,_Negros_Occidental;_10-24-2022).jpg",
  lacson: "Bacolod_downtown,_Lacson_Street,_capitol_area_(Bacolod,_Negros_Occidental;_11-01-2022).jpg",
  centralMarket: "Bacolod_Central_Market_(Gatuslao-Gonzaga,_Bacolod,_Negros_Occidental;_10-23-2022).jpg",
  tanaDicang: "Balay_ni_Tana_Dicang_(Rizal_Street,_Talisay,_Negros_Occidental;_10-30-2022).jpg",
  mambukal: "Mambukal_Mountain_Resort.jpg",
  mambukalFalls: "Mambukal_Waterfalls.jpg",
  mambukalBath: "Ishiwata_Bath_House,_Mambukal.JPG",
  campuestohan: "Campuestohan_birds-eye_view.jpg",
  balayNegrense: "Balay_Negrense_in_Silay.jpg",
  sanDiego: "San_Diego_Pro-Cathedral_(Zamora,_Silay,_Negros_Occidental;_10-30-2022).jpg",
  hofilena: "Manuel_Severino_Hofileña_Heritage_House.jpg",
  dumaguete: "Dumaguete_skyline,_Rizal_Boulevard,_Pantawan_(Dumaguete,_Negros_Oriental;_01-19-2023).jpg",
  rizalBlvd: "Dumaguete_City_Rizal_Boulevard.jpg",
  silliman: "Silliman_Hall,_Silliman_University,_Dumaguete_City.JPG",
  belfry: "Campanario_de_Dumaguete.jpg",
  apo: "Apo_Island_east.jpg",
  manjuyod: "Manjuyod_Sand_Bar,_Philippines.jpg",
  cambugahay: "Siquijor_-_Cambugahay_Falls.jpg",
  lazi: "Lazi_Church_of_Siquijor.jpg",
  paliton: "Paliton_Beach,_Siquijor,_Philippines.JPG",
  sipalay: "Sipalay_Beach_(Negros_Occidental,_Philippines).jpg",
  victorias: "Victorias_City_Hall_and_plaza,_Bacolod_North_Road_(Victorias,_Negros,_Occidental;_10-30-2022).jpg",
  bago: "Bago_City_Bantayan_Park_(Rizal_Street,_Bago_City,_Negros_Occidental;_10-20-2023).jpg",
  sanCarlos: "San_Carlos_Negros_Occidental_Philippines.jpg",
  kabankalan: "Kabankalan_City_Cathedral,_Negros_Occidental.jpg",
  inasal: "Chicken_Inasal.JPG",
  piaya: "Piaya_flatbread_(Philippines)_01.jpg",
  kansi: "Kansi.jpg",
};

// ---- Photos for rows that already exist (matched by lower-case name) ----
// kind: dest = a destination, place = a place, activity / meal = by listing name.
export const EXISTING_PHOTOS = [
  ["dest", "bacolod city", "bacolod"],
  ["place", "san sebastian cathedral", "sanSebastian"],
  ["place", "bacolod public plaza", "plaza"],
  ["place", "capitol park and lagoon", "capitol"],
  ["place", "the negros museum", "museum"],
  ["place", "the ruins", "ruins"],
  ["place", "campuestohan highland resort", "campuestohan"],
  ["place", "lacson street food stalls", "lacson"],
  ["place", "balay ni tana dicang", "tanaDicang"],
  ["dest", "silay city", "sanDiego"],
  ["place", "balay negrense", "balayNegrense"],
  ["place", "san diego pro-cathedral", "sanDiego"],
  ["place", "silay ancestral houses", "hofilena"],
  ["dest", "mambukal mountain resort", "mambukal"],
  ["place", "seven falls trail", "mambukalFalls"],
  ["place", "mambukal hot springs", "mambukalBath"],
  ["dest", "dumaguete city", "dumaguete"],
  ["dest", "sipalay city", "sipalay"],
  ["dest", "bago city", "bago"],
  ["place", "bantayan park", "bago"],
  ["dest", "san carlos city", "sanCarlos"],
  ["dest", "victorias city", "victorias"],
  ["activity", "piaya & pasalubong market tour", "piaya"],
  ["meal", "aida's chicken inasal (manokan country)", "inasal"],
  ["meal", "sharyn's cansi house", "kansi"],
];

// ---- New destinations (cities and areas people plan trips to) ----
export const DESTINATIONS = [
  { name: "Siquijor Island", region: "Siquijor", province: "Siquijor", city: "Siquijor", spot: "Siquijor Port", lat: 9.2140, lng: 123.5150, access: "Boat", photo: "paliton",
    desc: "Island province of the Negros Island Region, about an hour by ferry from Dumaguete, known for waterfalls, white-sand beaches and old coral-stone churches." },
  { name: "Kabankalan City", region: "Southern Negros", province: "Negros Occidental", city: "Kabankalan City", spot: "Poblacion", lat: 9.9900, lng: 122.8140, access: "Road", photo: "kabankalan",
    desc: "Inland city of southern Negros Occidental and a stopover on the road to Sipalay, with the Sinulog de Kabankalan festival in January." },
];

// ---- New places (spots inside a destination). parent = destination name, lower case ----
// est: a generic eatery or inn made up for the class dataset (IsSynthetic true).
export const PLACES = [
  // Bacolod
  { parent: "bacolod city", name: "Bacolod Central Market", city: "Bacolod City", spot: "Gatuslao–Gonzaga Streets", lat: 10.6700, lng: 122.9480, photo: "centralMarket",
    desc: "The city's main public market, with fish, produce, kakanin and piaya stalls under one roof." },
  // Dumaguete
  { parent: "dumaguete city", name: "Rizal Boulevard", city: "Dumaguete City", spot: "Rizal Boulevard", lat: 9.3075, lng: 123.3090, photo: "rizalBlvd",
    desc: "Seaside promenade lined with old acacia trees, lamp posts, cafés and street food stalls; busiest at sunrise and after sunset." },
  { parent: "dumaguete city", name: "Silliman University", city: "Dumaguete City", spot: "Hibbard Avenue", lat: 9.3115, lng: 123.3080, photo: "silliman",
    desc: "University founded in 1901. Silliman Hall, its oldest building, houses the university's anthropology museum." },
  { parent: "dumaguete city", name: "Dumaguete Belfry", city: "Dumaguete City", spot: "Perdices Street", lat: 9.3087, lng: 123.3046, photo: "belfry",
    desc: "Coral-stone bell tower from the Spanish period, once a lookout against raiders, beside St. Catherine of Alexandria Cathedral." },
  { parent: "dumaguete city", name: "Dumaguete Public Market", city: "Dumaguete City", spot: "Real Street", lat: 9.3100, lng: 123.3035,
    desc: "Busy city market known for its early-morning budbud kabog (millet rice cake) and sikwate (hot chocolate) stalls." },
  { parent: "dumaguete city", name: "Sans Rival Cakes and Pastries", city: "Dumaguete City", spot: "San Jose Street", lat: 9.3097, lng: 123.3080,
    desc: "Long-running Dumaguete bakery and café known for its silvanas and sans rival cake." },
  { parent: "dumaguete city", name: "Apo Island", city: "Dauin", spot: "Off Malatapay, Zamboanguita", lat: 9.0790, lng: 123.2700, access: "Boat", photo: "apo",
    desc: "Small volcanic island with a community-run marine sanctuary, known for sea turtles and coral gardens close to shore." },
  { parent: "dumaguete city", name: "Manjuyod Sandbar", city: "Manjuyod", spot: "Tañon Strait, off Bais City", lat: 9.6860, lng: 123.1900, access: "Boat", photo: "manjuyod",
    desc: "Long white sandbar in the Tañon Strait that shows at low tide, often visited with dolphin watching from Bais City." },
  { parent: "dumaguete city", name: "Twin Lakes Balinsasayao", city: "Sibulan", spot: "Balinsasayao Twin Lakes Natural Park", lat: 9.3570, lng: 123.1770,
    desc: "Two crater lakes in the forested highlands of Sibulan, with kayaking, a view deck and cool mountain air." },
  { parent: "dumaguete city", name: "Casaroro Falls", city: "Valencia", spot: "Brgy. Bong-ao", lat: 9.2930, lng: 123.2170,
    desc: "Tall, narrow waterfall in a gorge near Valencia, reached by a long concrete stairway and a rocky river walk." },
  { parent: "dumaguete city", name: "Dumaguete Budget Pension", city: "Dumaguete City", spot: "Downtown", lat: 9.3070, lng: 123.3030, est: true,
    desc: "Simple pension house near the downtown market." },
  { parent: "dumaguete city", name: "Dauin Beach Cottages", city: "Dauin", spot: "Dauin shoreline", lat: 9.1900, lng: 123.2680, est: true,
    desc: "Beachfront cottages on the Dauin shore, a common base for diving and Apo Island trips." },
  // Siquijor
  { parent: "siquijor island", name: "Cambugahay Falls", city: "Lazi", spot: "Brgy. Tigbawan", lat: 9.1430, lng: 123.6210, photo: "cambugahay",
    desc: "Three-tier waterfall with turquoise pools and rope swings, reached by about 130 steps down from the road." },
  { parent: "siquijor island", name: "Lazi Church and Convent", city: "Lazi", spot: "Poblacion", lat: 9.1275, lng: 123.6345, photo: "lazi",
    desc: "San Isidro Labrador Church and its large wooden convent, built of coral stone and hardwood in the late 1800s." },
  { parent: "siquijor island", name: "Paliton Beach", city: "San Juan", spot: "Brgy. Paliton", lat: 9.1920, lng: 123.4880, photo: "paliton",
    desc: "Quiet white-sand beach with coconut palms, known for its sunsets." },
  { parent: "siquijor island", name: "Salagdoong Beach", city: "Maria", spot: "Brgy. Salagdoong", lat: 9.2080, lng: 123.6740,
    desc: "Rocky cove with clear water and concrete cliff-jumping platforms, inside a forest reserve." },
  { parent: "siquijor island", name: "Old Enchanted Balete Tree", city: "Lazi", spot: "Brgy. Campalanas", lat: 9.1460, lng: 123.5960,
    desc: "Centuries-old balete tree with a spring-fed pool at its roots where small fish nibble at visitors' feet." },
  { parent: "siquijor island", name: "Siquijor Town Carinderia", city: "Siquijor", spot: "Near Siquijor Port", lat: 9.2135, lng: 123.5160, est: true,
    desc: "Small eatery near the port serving rice meals and local dishes." },
  { parent: "siquijor island", name: "San Juan Beachside Eatery", city: "San Juan", spot: "San Juan shoreline", lat: 9.1640, lng: 123.4950, est: true,
    desc: "Open-air eatery by the beach serving grilled seafood." },
  { parent: "siquijor island", name: "San Juan Budget Inn", city: "San Juan", spot: "National Road", lat: 9.1630, lng: 123.4970, est: true,
    desc: "Basic inn on the main road in San Juan." },
  { parent: "siquijor island", name: "Paliton Beach Cottages", city: "San Juan", spot: "Brgy. Paliton", lat: 9.1915, lng: 123.4890, est: true,
    desc: "Beach cottages a short walk from Paliton Beach." },
  // Kabankalan
  { parent: "kabankalan city", name: "Kabankalan City Cathedral", city: "Kabankalan City", spot: "Poblacion", lat: 9.9905, lng: 122.8145, photo: "kabankalan",
    desc: "Cathedral of St. Francis Xavier facing the city plaza." },
  { parent: "kabankalan city", name: "Kabankalan Town Carinderia", city: "Kabankalan City", spot: "Poblacion", lat: 9.9895, lng: 122.8130, est: true,
    desc: "Eatery near the plaza serving rice meals and soup." },
  { parent: "kabankalan city", name: "Kabankalan Budget Inn", city: "Kabankalan City", spot: "Poblacion", lat: 9.9890, lng: 122.8150, est: true,
    desc: "Simple inn near the bus terminal." },
  // Sipalay
  { parent: "sipalay city", name: "Sipalay Town Carinderia", city: "Sipalay City", spot: "Poblacion", lat: 9.7520, lng: 122.4050, est: true,
    desc: "Eatery in the town center serving rice meals and fresh fish." },
  { parent: "sipalay city", name: "Sipalay Budget Lodge", city: "Sipalay City", spot: "Poblacion", lat: 9.7525, lng: 122.4040, est: true,
    desc: "Simple lodge in town, near the jeepney stop to the beaches." },
  { parent: "sipalay city", name: "Sugar Beach Cottages", city: "Sipalay City", spot: "Brgy. Nauhang", lat: 9.7665, lng: 122.3935, access: "Boat", est: true,
    desc: "Beachfront cottages on Sugar Beach, reached by boat or a short coastal walk." },
  // Don Salvador Benedicto
  { parent: "don salvador benedicto", name: "DSB Roadside Carinderia", city: "Don Salvador Benedicto", spot: "Poblacion", lat: 10.5770, lng: 123.2110, est: true,
    desc: "Roadside eatery on the highway through town, serving rice meals and hot soup." },
  { parent: "don salvador benedicto", name: "DSB Highland Lodge", city: "Don Salvador Benedicto", spot: "Poblacion", lat: 10.5780, lng: 123.2120, est: true,
    desc: "Small lodge in the cool highlands of Don Salvador Benedicto." },
  // Bago
  { parent: "bago city", name: "Bago City Carinderia", city: "Bago City", spot: "Poblacion", lat: 10.5380, lng: 122.8360, est: true,
    desc: "Eatery near the city plaza serving rice meals." },
  // San Carlos
  { parent: "san carlos city", name: "San Carlos City Carinderia", city: "San Carlos City", spot: "Poblacion", lat: 10.4810, lng: 123.4180, est: true,
    desc: "Eatery near the port area serving rice meals and grilled fish." },
  { parent: "san carlos city", name: "San Carlos Budget Inn", city: "San Carlos City", spot: "Poblacion", lat: 10.4800, lng: 123.4170, est: true,
    desc: "Simple inn near the city center and the port." },
  // Northern Negros
  { parent: "victorias city", name: "Victorias City Carinderia", city: "Victorias City", spot: "Poblacion", lat: 10.9010, lng: 123.0710, est: true,
    desc: "Eatery near the city plaza serving rice meals." },
  { parent: "victorias city", name: "Victorias Budget Inn", city: "Victorias City", spot: "Poblacion", lat: 10.9000, lng: 123.0720, est: true,
    desc: "Simple inn along the national road." },
  { parent: "sagay marine reserve", name: "Sagay Seaside Eatery", city: "Sagay City", spot: "Vito Port area", lat: 10.9230, lng: 123.4280, est: true,
    desc: "Seaside eatery near the boat landing serving grilled seafood." },
];

// ---- New activities. place = place name, lower case ----
// tags: listing_attribute codes (category and price tags are worked out from the row itself).
export const ACTIVITIES = [
  { place: "bacolod central market", name: "Central Market Breakfast & Pasalubong Walk", type: "Culinary", dur: 90, cost: 150, open: "06:00", close: "11:00",
    desc: "Morning walk through the market's kakanin, piaya and dried-fish stalls with a light breakfast.", tags: ["indoor", "urban", "lively", "low_intensity", "family_friendly"] },
  { place: "bongbong's pasalubong center", name: "BongBong's Piaya Pasalubong Stop", type: "Culinary", dur: 45, cost: 150, open: "08:00", close: "20:00", photo: "piaya",
    desc: "Stop for piaya, napoleones and other Negrense delicacies to take home.", tags: ["indoor", "urban", "low_intensity", "family_friendly", "senior_friendly"] },
  { place: "balay ni tana dicang", name: "Balay ni Tana Dicang Heritage House Tour", type: "Heritage", dur: 60, cost: 100, open: "09:00", close: "17:00",
    desc: "Guided look through a 19th-century Talisay ancestral house that still has its original furniture.", tags: ["indoor", "quiet", "low_intensity", "family_friendly", "senior_friendly"] },
  { place: "rizal boulevard", name: "Rizal Boulevard Seaside Walk", type: "Coastal", dur: 60, cost: 0, open: "05:00", close: "22:00",
    desc: "Easy walk along the seawall, best at sunrise or after sunset when the stalls open.", tags: ["outdoor", "urban", "relaxing", "romantic", "low_intensity", "family_friendly", "pet_friendly", "senior_friendly", "wheelchair_accessible"] },
  { place: "silliman university", name: "Silliman Hall & Anthropology Museum", type: "Heritage", dur: 90, cost: 50, open: "08:00", close: "17:00",
    desc: "Walk around the old campus and see the anthropology museum's collection of local artifacts.", tags: ["indoor", "urban", "quiet", "low_intensity", "family_friendly", "senior_friendly"] },
  { place: "dumaguete belfry", name: "Dumaguete Belfry & Cathedral Visit", type: "Heritage", dur: 45, cost: 0, open: "06:00", close: "19:00",
    desc: "Short stop at the old bell tower and St. Catherine of Alexandria Cathedral next to it.", tags: ["outdoor", "urban", "quiet", "low_intensity", "family_friendly", "senior_friendly", "wheelchair_accessible"] },
  { place: "dumaguete public market", name: "Budbud & Sikwate Market Breakfast Walk", type: "Culinary", dur: 60, cost: 120, open: "05:00", close: "10:00",
    desc: "Early-morning stop at the market's painitan stalls for budbud kabog, sikwate and ripe mango.", tags: ["indoor", "urban", "lively", "social", "low_intensity", "family_friendly"] },
  { place: "sans rival cakes and pastries", name: "Silvanas Tasting at Sans Rival", type: "Culinary", dur: 45, cost: 180, open: "08:00", close: "21:00",
    desc: "Try the frozen silvanas and a slice of sans rival in the café.", tags: ["indoor", "urban", "social", "low_intensity", "family_friendly", "senior_friendly", "air_conditioned"] },
  { place: "apo island", name: "Apo Island Snorkeling Day Trip", type: "Coastal", dur: 360, cost: 1500, open: "07:00", close: "15:00",
    desc: "Boat from Malatapay to Apo Island to snorkel with sea turtles over the sanctuary's coral; fees and boat share included in the estimate.", tags: ["outdoor", "moderate_intensity", "social", "reservation_required"] },
  { place: "manjuyod sandbar", name: "Manjuyod Sandbar & Dolphin Watching", type: "Coastal", dur: 420, cost: 900, open: "06:00", close: "14:00",
    desc: "Morning boat out of Bais to look for dolphins in the Tañon Strait, then time on the sandbar at low tide.", tags: ["outdoor", "relaxing", "social", "low_intensity", "family_friendly", "reservation_required"] },
  { place: "twin lakes balinsasayao", name: "Twin Lakes Kayaking & View Deck", type: "Nature", dur: 180, cost: 300, open: "08:00", close: "16:00",
    desc: "Paddle on Lake Balinsasayao and walk up to the view deck over both lakes; entrance and kayak rental estimated.", tags: ["outdoor", "mountain", "quiet", "relaxing", "moderate_intensity", "family_friendly"] },
  { place: "casaroro falls", name: "Casaroro Falls Hike", type: "Nature", dur: 150, cost: 50, open: "08:00", close: "16:00",
    desc: "Climb down the long stairway and walk the riverbed to the foot of the falls. Not for wet days.", tags: ["outdoor", "mountain", "countryside", "high_intensity", "quiet"] },
  { place: "cambugahay falls", name: "Cambugahay Falls Swim & Rope Swing", type: "Nature", dur: 150, cost: 100, open: "07:00", close: "17:00",
    desc: "Swim in the falls' turquoise pools and try the rope swing; environmental fee estimated.", tags: ["outdoor", "countryside", "lively", "social", "moderate_intensity", "family_friendly"] },
  { place: "lazi church and convent", name: "Lazi Church & Convent Visit", type: "Heritage", dur: 45, cost: 0, open: "07:00", close: "17:00",
    desc: "See the coral-stone church and walk past the long wooden convent across the road.", tags: ["indoor", "countryside", "quiet", "low_intensity", "family_friendly", "senior_friendly"] },
  { place: "paliton beach", name: "Paliton Beach Sunset", type: "Coastal", dur: 120, cost: 0, open: "06:00", close: "19:00",
    desc: "Swim and stay for the sunset on a quiet palm-lined beach.", tags: ["outdoor", "romantic", "relaxing", "quiet", "low_intensity", "family_friendly", "pet_friendly"] },
  { place: "salagdoong beach", name: "Salagdoong Beach Cliff Jumping", type: "Coastal", dur: 150, cost: 50, open: "08:00", close: "17:00",
    desc: "Clear-water cove with jumping platforms of different heights; entrance fee estimated.", tags: ["outdoor", "lively", "social", "high_intensity"] },
  { place: "old enchanted balete tree", name: "Balete Tree Fish Spa", type: "Nature", dur: 45, cost: 50, open: "08:00", close: "17:00",
    desc: "Short stop at the old balete tree and its spring pool, where small fish nibble at your feet.", tags: ["outdoor", "countryside", "quiet", "low_intensity", "family_friendly", "senior_friendly"] },
  { place: "kabankalan city cathedral", name: "Kabankalan Cathedral & Plaza Stroll", type: "Heritage", dur: 45, cost: 0, open: "06:00", close: "19:00",
    desc: "Short visit to the cathedral and the plaza in front of it.", tags: ["outdoor", "urban", "quiet", "low_intensity", "family_friendly", "senior_friendly", "wheelchair_accessible"] },
  { place: "bantayan park", name: "Bantayan Park Stroll", type: "Heritage", dur: 45, cost: 0, open: "06:00", close: "20:00",
    desc: "Walk through Bago City's riverside park and the monuments around it.", tags: ["outdoor", "urban", "relaxing", "low_intensity", "family_friendly", "pet_friendly", "senior_friendly"] },
  { place: "sipaway island", name: "Sipaway Island Day Trip", type: "Coastal", dur: 300, cost: 200, open: "07:00", close: "16:00",
    desc: "Short boat ride from San Carlos to Sipaway for its quiet beaches and island roads; boat and fees estimated.", tags: ["outdoor", "countryside", "quiet", "relaxing", "low_intensity", "family_friendly"] },
];

// Activities that already exist but have no price: class estimate per person.
export const PRICE_FILL = [
  ["punta ballo snorkeling", 150],
  ["carbin reef sandbar excursion", 450],
  ["buenos aires mountain springs", 100],
  ["danjugan island eco-tour", 2500],
  ["mag-aso falls visit", 50],
];

// ---- New meals ----
export const MEALS = [
  { place: "dumaguete public market", name: "Budbud & Sikwate Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 100, veg: true, vegan: true, halal: null, seafood: false,
    desc: "Sticky millet or rice budbud with thick native hot chocolate and ripe mango.", tags: ["indoor", "lively", "social"] },
  { place: "sans rival cakes and pastries", name: "Sans Rival Café Breakfast", type: "Breakfast", cuisine: "Café", price: 260, veg: true, vegan: false, halal: null, seafood: false,
    desc: "Coffee, a pastry or a simple breakfast plate in an air-conditioned café.", tags: ["indoor", "social", "air_conditioned", "family_friendly"] },
  { place: "rizal boulevard", name: "Boulevard Street Food Dinner", type: "Dinner", cuisine: "Street Food", price: 200, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Grilled skewers, fish balls and rice from the stalls along the boulevard.", tags: ["outdoor", "lively", "social"] },
  { place: "rizal boulevard", name: "Seafood Dinner by the Boulevard", type: "Dinner", cuisine: "Local Cuisine", price: 520, veg: true, vegan: false, halal: null, seafood: true,
    desc: "Sit-down grilled fish, squid and kinilaw facing the sea.", tags: ["outdoor", "romantic", "relaxing", "family_friendly"] },
  { place: "siquijor town carinderia", name: "Siquijor Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 120, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Rice, egg and fried fish or longganisa.", tags: ["indoor", "quiet"] },
  { place: "san juan beachside eatery", name: "San Juan Beachside Seafood Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 420, veg: true, vegan: false, halal: null, seafood: true,
    desc: "Grilled catch of the day with rice, eaten by the beach.", tags: ["outdoor", "romantic", "relaxing"] },
  { place: "kabankalan town carinderia", name: "Kabankalan Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 100, veg: false, vegan: false, halal: null, seafood: false,
    desc: "Rice meal with egg and a choice of viand.", tags: ["indoor", "quiet"] },
  { place: "kabankalan town carinderia", name: "Kabankalan Carinderia Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 180, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Rice with grilled fish or a bowl of soup.", tags: ["indoor", "quiet"] },
  { place: "sipalay town carinderia", name: "Sipalay Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 120, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Rice, egg and fresh fried fish.", tags: ["indoor", "quiet"] },
  { place: "punta ballo beach", name: "Punta Ballo Seaside Grill Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 450, veg: true, vegan: false, halal: null, seafood: true,
    desc: "Grilled seafood and vegetables near the beach.", tags: ["outdoor", "romantic", "relaxing"] },
  { place: "dsb roadside carinderia", name: "DSB Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 120, veg: false, vegan: false, halal: null, seafood: false,
    desc: "Rice meal with hot soup for the cool highland morning.", tags: ["indoor", "quiet", "mountain"] },
  { place: "dsb roadside carinderia", name: "DSB Highland Grill Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 280, veg: true, vegan: false, halal: null, seafood: false,
    desc: "Grilled chicken or pork with highland vegetables.", tags: ["indoor", "quiet", "mountain"] },
  { place: "bago city carinderia", name: "Bago Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 100, veg: false, vegan: false, halal: null, seafood: false,
    desc: "Rice meal with egg and a choice of viand.", tags: ["indoor", "quiet"] },
  { place: "bago city carinderia", name: "Bago Carinderia Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 180, veg: false, vegan: false, halal: null, seafood: false,
    desc: "Rice with grilled meat or a bowl of soup.", tags: ["indoor", "quiet"] },
  { place: "san carlos city carinderia", name: "San Carlos Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 100, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Rice, egg and fried fish.", tags: ["indoor", "quiet"] },
  { place: "san carlos city carinderia", name: "San Carlos Seaside Grill Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 320, veg: true, vegan: false, halal: null, seafood: true,
    desc: "Grilled fish and squid with rice.", tags: ["indoor", "relaxing"] },
  { place: "victorias city carinderia", name: "Victorias Carinderia Breakfast", type: "Breakfast", cuisine: "Local Cuisine", price: 100, veg: false, vegan: false, halal: null, seafood: false,
    desc: "Rice meal with egg and a choice of viand.", tags: ["indoor", "quiet"] },
  { place: "sagay seaside eatery", name: "Sagay Seafood Dinner", type: "Dinner", cuisine: "Local Cuisine", price: 380, veg: false, vegan: false, halal: null, seafood: true,
    desc: "Grilled fish, shrimp and rice near the boat landing.", tags: ["outdoor", "relaxing"] },
];

// ---- New lodging ----
export const LODGING = [
  { place: "dumaguete budget pension", name: "Dumaguete Budget Pension", type: "Budget Inn", price: 950, cap: 2, address: "Downtown, Dumaguete City", tags: ["urban", "wifi", "air_conditioned"] },
  { place: "dauin beach cottages", name: "Dauin Beach Cottages", type: "Resort", price: 3200, cap: 2, address: "Dauin shoreline, Negros Oriental", tags: ["beachfront", "relaxing", "quiet", "wifi", "breakfast_included", "family_friendly"] },
  { place: "san juan budget inn", name: "San Juan Budget Inn", type: "Budget Inn", price: 1000, cap: 2, address: "National Road, San Juan, Siquijor", tags: ["countryside", "quiet", "wifi"] },
  { place: "paliton beach cottages", name: "Paliton Beach Cottages", type: "Resort", price: 2600, cap: 2, address: "Brgy. Paliton, San Juan, Siquijor", tags: ["beachfront", "romantic", "relaxing", "wifi", "family_friendly"] },
  { place: "kabankalan budget inn", name: "Kabankalan Budget Inn", type: "Budget Inn", price: 900, cap: 2, address: "Poblacion, Kabankalan City", tags: ["urban", "air_conditioned", "wifi", "parking"] },
  { place: "sipalay budget lodge", name: "Sipalay Budget Lodge", type: "Budget Inn", price: 900, cap: 2, address: "Poblacion, Sipalay City", tags: ["quiet", "wifi"] },
  { place: "sugar beach cottages", name: "Sugar Beach Cottages", type: "Resort", price: 2400, cap: 2, address: "Brgy. Nauhang, Sipalay City", tags: ["beachfront", "relaxing", "romantic", "quiet"] },
  { place: "dsb highland lodge", name: "DSB Highland Lodge", type: "Budget Inn", price: 1300, cap: 2, address: "Poblacion, Don Salvador Benedicto", tags: ["mountain", "quiet", "relaxing", "parking", "family_friendly"] },
  { place: "buenos aires mountain resort", name: "Buenos Aires Mountain Resort Room", type: "Resort", price: 1600, cap: 2, address: "Brgy. Ilijan, Bago City", tags: ["mountain", "countryside", "pool", "relaxing", "family_friendly", "parking"] },
  { place: "san carlos budget inn", name: "San Carlos Budget Inn", type: "Budget Inn", price: 1000, cap: 2, address: "Poblacion, San Carlos City", tags: ["urban", "air_conditioned", "wifi"] },
  { place: "victorias budget inn", name: "Victorias Budget Inn", type: "Budget Inn", price: 1000, cap: 2, address: "National Road, Victorias City", tags: ["urban", "air_conditioned", "wifi", "parking"] },
];

// ---- New transport rows. dest = destination name the row belongs to ----
export const TRANSPORT = [
  { dest: "dumaguete city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 15, fare: 15, unit: "PerPerson", level: "Local", basis: "Per Person" },
  { dest: "dumaguete city", type: "Jeepney", provider: "Local Jeepney / Multicab", route: "Local trip between stops", dur: 20, fare: 15, unit: "PerPerson", level: "Local", basis: "Per Person" },
  { dest: "siquijor island", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 25, fare: 150, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "siquijor island", type: "Jeepney", provider: "Local Jeepney", route: "Local trip between stops", dur: 35, fare: 30, unit: "PerPerson", level: "Local", basis: "Per Person" },
  { dest: "kabankalan city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 15, fare: 60, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "sipalay city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 20, fare: 80, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "don salvador benedicto", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 20, fare: 80, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "bago city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 15, fare: 60, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "bago city", type: "Jeepney", provider: "Local Jeepney", route: "Local trip between stops", dur: 20, fare: 15, unit: "PerPerson", level: "Local", basis: "Per Person" },
  { dest: "san carlos city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 15, fare: 60, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "victorias city", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 15, fare: 60, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  { dest: "victorias city", type: "Jeepney", provider: "Local Jeepney", route: "Local trip between stops", dur: 20, fare: 15, unit: "PerPerson", level: "Local", basis: "Per Person" },
  { dest: "sagay marine reserve", type: "Tricycle", provider: "Local Tricycle", route: "Local trip between stops", dur: 20, fare: 80, unit: "PerVehicle", cap: 3, level: "Local", basis: "Per Vehicle" },
  // Between cities (shown on the getting-around screen and the inter-city comparison).
  { dest: "bacolod city", type: "Ceres Bus", provider: "Vallacar Transit (Ceres Liner)", route: "Bacolod South Terminal to Dumaguete City", dur: 360, fare: 480, unit: "PerPerson", level: "Inter-City", basis: "Per Person",
    from: "Bacolod City", to: "Dumaguete City", board: "Bacolod South Terminal", drop: "Dumaguete Ceres Terminal", schedule: "Several trips a day", booking: "Pay at the terminal or on board" },
  { dest: "bacolod city", type: "Ceres Bus", provider: "Vallacar Transit (Ceres Liner)", route: "Bacolod South Terminal to Kabankalan City", dur: 150, fare: 160, unit: "PerPerson", level: "Inter-City", basis: "Per Person",
    from: "Bacolod City", to: "Kabankalan City", board: "Bacolod South Terminal", drop: "Kabankalan Terminal", schedule: "Frequent daily trips", booking: "Pay on board" },
  { dest: "bacolod city", type: "Ceres Bus", provider: "Vallacar Transit (Ceres Liner)", route: "Bacolod North Terminal to Victorias City", dur: 75, fare: 60, unit: "PerPerson", level: "Inter-City", basis: "Per Person",
    from: "Bacolod City", to: "Victorias City", board: "Bacolod North Terminal", drop: "Victorias Terminal", schedule: "Frequent daily trips", booking: "Pay on board" },
  { dest: "bacolod city", type: "Jeepney", provider: "Bago-bound jeepney", route: "Bacolod Libertad to Bago City", dur: 50, fare: 35, unit: "PerPerson", level: "Inter-City", basis: "Per Person",
    from: "Bacolod City", to: "Bago City", board: "Libertad Terminal", drop: "Bago City Plaza", schedule: "Leaves when full, through the day", booking: "Pay the driver" },
  { dest: "dumaguete city", type: "Boat", provider: "Fast craft or RoRo ferry", route: "Dumaguete Port to Siquijor Port", dur: 75, fare: 250, unit: "PerPerson", level: "Inter-City", basis: "Per Person",
    from: "Dumaguete City", to: "Siquijor", board: "Dumaguete Port", drop: "Siquijor Port", schedule: "Several trips a day", booking: "Buy tickets at the port; arrive early on weekends" },
];

// ---- Tags for listings that already exist (adds to the 71 tags from 0011/0012) ----
export const EXISTING_TAGS = {
  activity: {
    "san sebastian cathedral": ["indoor", "urban", "quiet", "low_intensity", "family_friendly", "senior_friendly"],
    "old town walking tour": ["outdoor", "urban", "social", "moderate_intensity", "family_friendly"],
    "the negros museum": ["indoor", "urban", "quiet", "low_intensity", "family_friendly", "senior_friendly", "air_conditioned"],
    "bacolod art district (orange project)": ["indoor", "urban", "social", "lively", "low_intensity"],
    "capitol park and lagoon": ["outdoor", "urban", "relaxing", "low_intensity", "family_friendly", "pet_friendly", "senior_friendly"],
    "the ruins (talisay)": ["outdoor", "countryside", "romantic", "relaxing", "low_intensity", "family_friendly"],
    "campuestohan highland resort day pass": ["outdoor", "mountain", "lively", "moderate_intensity", "family_friendly"],
    "lakawon island day tour": ["outdoor", "relaxing", "social", "low_intensity", "family_friendly"],
    "piaya & pasalubong market tour": ["indoor", "urban", "lively", "low_intensity", "family_friendly"],
    "night market crawl": ["outdoor", "urban", "lively", "social", "low_intensity"],
    "balay negrense museum": ["indoor", "quiet", "low_intensity", "family_friendly", "senior_friendly"],
    "sugar museum tour": ["indoor", "quiet", "low_intensity", "family_friendly", "senior_friendly"],
    "ancestral house circuit": ["outdoor", "urban", "quiet", "moderate_intensity", "family_friendly"],
    "san diego pro-cathedral visit": ["indoor", "quiet", "low_intensity", "family_friendly", "senior_friendly"],
    "mambukal seven falls & sulfur hot springs": ["outdoor", "mountain", "high_intensity", "social"],
    "hot springs soak": ["outdoor", "mountain", "relaxing", "low_intensity", "family_friendly", "senior_friendly"],
    "garden trail walk": ["outdoor", "mountain", "quiet", "low_intensity", "family_friendly", "pet_friendly"],
    "malatan-og falls viewdeck stop": ["outdoor", "mountain", "quiet", "low_intensity", "family_friendly", "senior_friendly"],
    "sugar beach swimming & kayaking": ["outdoor", "relaxing", "moderate_intensity", "family_friendly"],
    "punta ballo snorkeling": ["outdoor", "quiet", "moderate_intensity"],
    "carbin reef sandbar excursion": ["outdoor", "social", "low_intensity", "family_friendly", "reservation_required"],
    "buenos aires mountain springs": ["outdoor", "mountain", "relaxing", "low_intensity", "family_friendly"],
    "angry christ chapel visit": ["indoor", "quiet", "low_intensity", "senior_friendly", "family_friendly"],
    "danjugan island eco-tour": ["outdoor", "quiet", "moderate_intensity", "reservation_required"],
    "mag-aso falls visit": ["outdoor", "countryside", "moderate_intensity", "quiet"],
    "bacolod public plaza": ["outdoor", "urban", "relaxing", "low_intensity", "family_friendly", "pet_friendly", "senior_friendly", "wheelchair_accessible"],
  },
  meal: {
    "carinderia breakfast": ["indoor", "quiet"],
    "café breakfast set": ["indoor", "social", "air_conditioned"],
    "public market breakfast": ["indoor", "lively"],
    "hotel buffet breakfast": ["indoor", "air_conditioned", "family_friendly"],
    "aida's chicken inasal (manokan country)": ["outdoor", "lively", "social", "family_friendly"],
    "seaside seafood dinner": ["outdoor", "romantic", "relaxing"],
    "hotel rooftop dinner": ["outdoor", "romantic", "urban"],
    "street food grill dinner": ["outdoor", "lively", "social"],
    "heritage café breakfast": ["indoor", "quiet"],
    "silay carinderia breakfast": ["indoor", "quiet"],
    "heritage café dinner": ["indoor", "quiet", "romantic"],
    "silay kapehan dinner": ["indoor", "quiet"],
    "resort canteen breakfast": ["indoor", "mountain", "family_friendly"],
    "cottage breakfast set": ["indoor", "mountain", "quiet"],
    "resort canteen dinner": ["indoor", "mountain", "family_friendly"],
    "cottage dinner set": ["indoor", "mountain", "quiet"],
    "sharyn's cansi house": ["indoor", "urban", "lively", "family_friendly"],
    "el ideal bakery (silay)": ["indoor", "quiet", "family_friendly", "senior_friendly"],
  },
  lodging: {
    "downtown budget inn": ["urban", "wifi"],
    "garden hotel twin room": ["urban", "wifi", "air_conditioned", "breakfast_included"],
    "city boutique hotel": ["urban", "wifi", "air_conditioned", "romantic"],
    "beachfront resort suite": ["beachfront", "pool", "relaxing", "family_friendly"],
    "seaside resort suite": ["beachfront", "pool", "romantic", "relaxing"],
    "silay budget lodge": ["quiet", "wifi"],
    "silay heritage inn": ["quiet", "wifi", "air_conditioned"],
    "mambukal mountain resort cabin": ["mountain", "quiet"],
    "mambukal cottage": ["mountain", "quiet", "family_friendly"],
    "bacolod pension house": ["urban", "wifi", "air_conditioned"],
    "lacson business hotel": ["urban", "wifi", "air_conditioned", "parking"],
    "silay heritage homestay": ["quiet", "wifi", "breakfast_included"],
    "silay garden hotel": ["quiet", "wifi", "air_conditioned", "parking"],
    "mambukal forest cabin": ["mountain", "quiet", "relaxing"],
    "mambukal mountain resort villa": ["mountain", "pool", "family_friendly", "parking"],
    "circle inn hotel & suites": ["urban", "wifi", "air_conditioned", "pool", "parking"],
    "go hotels bacolod": ["urban", "wifi", "air_conditioned"],
    "l'fisher hotel bacolod": ["urban", "wifi", "air_conditioned", "pool", "parking"],
    "park inn by radisson bacolod": ["urban", "wifi", "air_conditioned", "pool", "parking"],
    "seda capitol central": ["urban", "wifi", "air_conditioned", "pool", "parking"],
    "lakawon island resort cottage": ["beachfront", "relaxing", "family_friendly"],
    "hotel essencia dumaguete": ["urban", "wifi", "air_conditioned"],
  },
};

// ---- Ratings and reviews (synthetic, IsSynthetic true in the database) ----
// Reviewer names are made-up first names with an initial. Text is short and modest.
export const REVIEWERS = ["Mika R.", "Jolo P.", "Ana S.", "Carlo D.", "Bea T.", "Paolo M.", "Kim L.", "Rafa G.", "Joy V.", "Nico A.", "Lea C.", "Marco B.", "Trish E.", "Ivan N.", "Hannah K.", "Den F.", "Clara O.", "Gab H.", "Ria U.", "Tonio J.", "Sam Y.", "Pia Q.", "Leo W.", "Faye Z."];
export const REVIEW_TEXT = {
  Heritage: {
    good: ["Well kept and worth the stop. We spent about an hour here.", "Nice place to learn some local history. Go early before it gets warm.", "Beautiful old details everywhere. The staff were happy to answer questions.", "A calm visit. Good for families and older relatives."],
    mixed: ["Interesting, though some signs were hard to read.", "Worth a short stop, but it was crowded on a weekend afternoon.", "Nice building. A few areas were closed when we came."],
  },
  Nature: {
    good: ["Cool air and clean water. Bring shoes with good grip.", "Lovely views and an easy pace for most of the way.", "A relaxing half day. We would come back.", "The water was clear and the trail was well marked."],
    mixed: ["Pretty, but the paths were slippery after the rain.", "Nice spot, though the entrance area was busy and noisy.", "Worth it, but bring water. There is not much to buy on the way."],
  },
  Coastal: {
    good: ["Clear water and soft sand. Come early for the calmest sea.", "Good swimming and a quiet stretch of beach.", "We saw a lot of fish close to shore. Bring a hat, shade is limited.", "A relaxing day by the sea. Boats left on time."],
    mixed: ["Nice beach, but it got windy in the afternoon.", "Good trip overall. The boat ride back was a little rough.", "Pretty spot, though it was more crowded than we expected."],
  },
  Culinary: {
    good: ["Tasty and fairly priced. We would order the same again.", "Simple food done well. Portions were good for two.", "Good local flavors and friendly service.", "Fresh and filling. Worth the short wait."],
    mixed: ["Good food, but service was slow at dinner time.", "Tasty, though seating is basic and it gets warm.", "Decent for the price. Cash is easier here."],
  },
  Lodging: {
    good: ["Clean room and helpful staff. Good value for the area.", "Comfortable bed and quiet at night.", "Easy check-in and a convenient location.", "Simple but clean. We slept well."],
    mixed: ["Clean enough, but the Wi-Fi was patchy at night.", "Fine for a night or two. The room was a bit small.", "Good location, though the walls are thin."],
  },
  Destination: {
    good: ["A good base for a few days. Easy to get around.", "Plenty to see in a short trip, and the food was great.", "Friendly people and a relaxed pace."],
    mixed: ["Nice to visit, though traffic was heavy at rush hour.", "Worth a trip. Plan around the weather."],
  },
};
