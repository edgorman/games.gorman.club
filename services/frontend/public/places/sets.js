/* The groups of places to name. To add a group, add it to SETS and draw its map (scripts/places-maps.mjs). Nothing else changes.

   id       its map is maps/<id>.json, and the ids of the shapes there are the names below in lower case with hyphens
   title    on the menu. what: 'You named 12 of 50 <what>'
   each     seconds for each name at the normal pace
   names    'Name=other name|other name; Name; ...'. Accents, capitals, punctuation, 'the', 'of' and 'and' never matter
   codes    in place of names: a list from COUNTRIES, whose codes are the ids on the map
   capitals in place of names: the capital of each country, by code. The country is the shape on the map, and the capital is its spot
   river    the names are rivers, so 'River Nile' and 'Nile River' count too, and the shapes are lines
   around   in place of names: a round about one country, chosen from this table of its neighbours. Its map is maps/<id>/<code>.json
   others   real names near enough to an answer to pass for a slip of it. They never count
   note     what counts, where somebody could disagree */
window.PlaceSets = (() => {
const COUNTRIES = {
    AFG: 'Afghanistan', AGO: 'Angola', ALB: 'Albania', AND: 'Andorra', ARE: 'United Arab Emirates|UAE|Emirates',
    ARG: 'Argentina', ARM: 'Armenia', ATG: 'Antigua and Barbuda|Antigua', AUS: 'Australia', AUT: 'Austria',
    AZE: 'Azerbaijan', BDI: 'Burundi', BEL: 'Belgium', BEN: 'Benin', BFA: 'Burkina Faso|Burkina',
    BGD: 'Bangladesh', BGR: 'Bulgaria', BHR: 'Bahrain', BHS: 'The Bahamas', BIH: 'Bosnia and Herzegovina|Bosnia',
    BLR: 'Belarus', BLZ: 'Belize', BOL: 'Bolivia', BRA: 'Brazil', BRB: 'Barbados',
    BRN: 'Brunei|Brunei Darussalam', BTN: 'Bhutan', BWA: 'Botswana', CAF: 'Central African Republic|CAR', CAN: 'Canada',
    CHE: 'Switzerland', CHL: 'Chile', CHN: 'China|People\'s Republic of China', CIV: 'Ivory Coast|Côte d\'Ivoire', CMR: 'Cameroon',
    COD: 'DR Congo|Democratic Republic of the Congo|DRC|Congo Kinshasa|Dem Rep Congo', COG: 'Republic of the Congo|Congo|Congo Brazzaville', COL: 'Colombia', COM: 'Comoros', CPV: 'Cape Verde|Cabo Verde',
    CRI: 'Costa Rica', CUB: 'Cuba', CYP: 'Cyprus', CZE: 'Czechia|Czech Republic', DEU: 'Germany',
    DJI: 'Djibouti', DMA: 'Dominica', DNK: 'Denmark', DOM: 'Dominican Republic', DZA: 'Algeria',
    ECU: 'Ecuador', EGY: 'Egypt', ERI: 'Eritrea', ESP: 'Spain', EST: 'Estonia',
    ETH: 'Ethiopia', FIN: 'Finland', FJI: 'Fiji', FRA: 'France', FSM: 'Micronesia',
    GAB: 'Gabon', GBR: 'United Kingdom|UK|Great Britain|Britain', GEO: 'Georgia', GHA: 'Ghana', GIN: 'Guinea',
    GMB: 'The Gambia', GNB: 'Guinea-Bissau', GNQ: 'Equatorial Guinea', GRC: 'Greece', GRD: 'Grenada',
    GTM: 'Guatemala', GUY: 'Guyana', HND: 'Honduras', HRV: 'Croatia', HTI: 'Haiti',
    HUN: 'Hungary', IDN: 'Indonesia', IND: 'India', IRL: 'Ireland|Republic of Ireland|Eire', IRN: 'Iran',
    IRQ: 'Iraq', ISL: 'Iceland', ISR: 'Israel', ITA: 'Italy', JAM: 'Jamaica',
    JOR: 'Jordan', JPN: 'Japan', KAZ: 'Kazakhstan', KEN: 'Kenya', KGZ: 'Kyrgyzstan',
    KHM: 'Cambodia', KIR: 'Kiribati', KNA: 'Saint Kitts and Nevis', KOR: 'South Korea|Republic of Korea', KOS: 'Kosovo',
    KWT: 'Kuwait', LAO: 'Laos', LBN: 'Lebanon', LBR: 'Liberia', LBY: 'Libya',
    LCA: 'Saint Lucia', LIE: 'Liechtenstein', LKA: 'Sri Lanka', LSO: 'Lesotho', LTU: 'Lithuania',
    LUX: 'Luxembourg|Luxemburg', LVA: 'Latvia', MAR: 'Morocco', MCO: 'Monaco', MDA: 'Moldova',
    MDG: 'Madagascar', MDV: 'Maldives', MEX: 'Mexico', MHL: 'Marshall Islands', MKD: 'North Macedonia|Macedonia',
    MLI: 'Mali', MLT: 'Malta', MMR: 'Myanmar|Burma', MNE: 'Montenegro', MNG: 'Mongolia',
    MOZ: 'Mozambique', MRT: 'Mauritania', MUS: 'Mauritius', MWI: 'Malawi', MYS: 'Malaysia',
    NAM: 'Namibia', NER: 'Niger', NGA: 'Nigeria', NIC: 'Nicaragua', NLD: 'Netherlands|Holland',
    NOR: 'Norway', NPL: 'Nepal', NRU: 'Nauru', NZL: 'New Zealand', OMN: 'Oman',
    PAK: 'Pakistan', PAN: 'Panama', PER: 'Peru', PHL: 'Philippines', PLW: 'Palau',
    PNG: 'Papua New Guinea', POL: 'Poland', PRK: 'North Korea', PRT: 'Portugal', PRY: 'Paraguay',
    PSX: 'Palestine|State of Palestine|West Bank|Gaza', QAT: 'Qatar', ROU: 'Romania', RUS: 'Russia|Russian Federation', RWA: 'Rwanda',
    SAH: 'Western Sahara', SAU: 'Saudi Arabia', SDN: 'Sudan', SDS: 'South Sudan', SEN: 'Senegal',
    SGP: 'Singapore', SLB: 'Solomon Islands', SLE: 'Sierra Leone', SLV: 'El Salvador', SMR: 'San Marino',
    SOM: 'Somalia', SRB: 'Serbia', STP: 'São Tomé and Príncipe', SUR: 'Suriname|Surinam', SVK: 'Slovakia|Slovak Republic',
    SVN: 'Slovenia', SWE: 'Sweden', SWZ: 'Eswatini|Swaziland', SYC: 'Seychelles', SYR: 'Syria',
    TCD: 'Chad', TGO: 'Togo', THA: 'Thailand', TJK: 'Tajikistan', TKM: 'Turkmenistan',
    TLS: 'East Timor|Timor-Leste', TON: 'Tonga', TTO: 'Trinidad and Tobago', TUN: 'Tunisia', TUR: 'Turkey|Türkiye',
    TUV: 'Tuvalu', TWN: 'Taiwan', TZA: 'Tanzania', UGA: 'Uganda', UKR: 'Ukraine',
    URY: 'Uruguay', USA: 'United States|USA|US|America|United States of America', UZB: 'Uzbekistan', VAT: 'Vatican City|Vatican|Holy See', VCT: 'Saint Vincent and the Grenadines',
    VEN: 'Venezuela', VNM: 'Vietnam', VUT: 'Vanuatu', WSM: 'Samoa', YEM: 'Yemen',
    ZAF: 'South Africa', ZMB: 'Zambia', ZWE: 'Zimbabwe',
};
const TERRITORIES = { GUF: 'French Guiana|French Guyana|France' }; // Brazil and Suriname border it

// Land borders, from the maps' own outlines, for every country with three or more.
const NEIGHBOURS = {
    AFG: 'CHN IRN PAK TJK TKM UZB', AGO: 'COD COG NAM ZMB', ALB: 'GRC KOS MKD MNE',
    ARG: 'BOL BRA CHL PRY URY', ARM: 'AZE GEO IRN TUR', AUT: 'CHE CZE DEU HUN ITA LIE SVK SVN',
    AZE: 'ARM GEO IRN RUS TUR', BDI: 'COD RWA TZA', BEL: 'DEU FRA LUX NLD',
    BEN: 'BFA NER NGA TGO', BFA: 'BEN CIV GHA MLI NER TGO', BGR: 'GRC MKD ROU SRB TUR',
    BIH: 'HRV MNE SRB', BLR: 'LTU LVA POL RUS UKR', BOL: 'ARG BRA CHL PER PRY',
    BRA: 'ARG BOL COL GUF GUY PER PRY SUR URY VEN', BWA: 'NAM ZAF ZMB ZWE', CAF: 'CMR COD COG SDN SDS TCD',
    CHE: 'AUT DEU FRA ITA LIE', CHL: 'ARG BOL PER', CHN: 'AFG BTN IND KAZ KGZ LAO MMR MNG NPL PAK PRK RUS TJK VNM',
    CIV: 'BFA GHA GIN LBR MLI', CMR: 'CAF COG GAB GNQ NGA TCD', COD: 'AGO BDI CAF COG RWA SDS TZA UGA ZMB',
    COG: 'AGO CAF CMR COD GAB', COL: 'BRA ECU PAN PER VEN', CZE: 'AUT DEU POL SVK',
    DEU: 'AUT BEL CHE CZE DNK FRA LUX NLD POL', DJI: 'ERI ETH SOM', DZA: 'LBY MAR MLI MRT NER SAH TUN',
    EGY: 'ISR LBY PSX SDN', ERI: 'DJI ETH SDN', ESP: 'AND FRA MAR PRT',
    ETH: 'DJI ERI KEN SDN SDS SOM', FIN: 'NOR RUS SWE', FRA: 'AND BEL CHE DEU ESP ITA LUX MCO',
    GAB: 'CMR COG GNQ', GEO: 'ARM AZE RUS TUR', GHA: 'BFA CIV TGO',
    GIN: 'CIV GNB LBR MLI SEN SLE', GRC: 'ALB BGR MKD TUR', GTM: 'BLZ HND MEX SLV',
    GUY: 'BRA SUR VEN', HND: 'GTM NIC SLV', HRV: 'BIH HUN MNE SRB SVN',
    HUN: 'AUT HRV ROU SRB SVK SVN UKR', IDN: 'MYS PNG TLS', IND: 'BGD BTN CHN MMR NPL PAK',
    IRN: 'AFG ARM AZE IRQ PAK TKM TUR', IRQ: 'IRN JOR KWT SAU SYR TUR', ISR: 'EGY JOR LBN PSX SYR',
    ITA: 'AUT CHE FRA SMR SVN VAT', JOR: 'IRQ ISR PSX SAU SYR', KAZ: 'CHN KGZ RUS TKM UZB',
    KEN: 'ETH SDS SOM TZA UGA', KGZ: 'CHN KAZ TJK UZB', KHM: 'LAO THA VNM',
    LAO: 'CHN KHM MMR THA VNM', LBR: 'CIV GIN SLE', LBY: 'DZA EGY NER SDN TCD TUN',
    LTU: 'BLR LVA POL RUS', LUX: 'BEL DEU FRA', LVA: 'BLR EST LTU RUS',
    MAR: 'DZA ESP SAH', MEX: 'BLZ GTM USA', MKD: 'ALB BGR GRC KOS SRB',
    MLI: 'BFA CIV DZA GIN MRT NER SEN', MMR: 'BGD CHN IND LAO THA', MNE: 'ALB BIH HRV KOS SRB',
    MOZ: 'MWI SWZ TZA ZAF ZMB ZWE', MRT: 'DZA MLI SAH SEN', MWI: 'MOZ TZA ZMB',
    MYS: 'BRN IDN THA', NAM: 'AGO BWA ZAF ZMB', NER: 'BEN BFA DZA LBY MLI NGA TCD',
    NGA: 'BEN CMR NER TCD', NOR: 'FIN RUS SWE', OMN: 'ARE SAU YEM',
    PAK: 'AFG CHN IND IRN', PER: 'BOL BRA CHL COL ECU', POL: 'BLR CZE DEU LTU RUS SVK UKR',
    PRK: 'CHN KOR RUS', PRY: 'ARG BOL BRA', ROU: 'BGR HUN MDA SRB UKR',
    RUS: 'AZE BLR CHN EST FIN GEO KAZ LTU LVA MNG NOR POL PRK UKR', RWA: 'BDI COD TZA UGA', SAU: 'ARE IRQ JOR KWT OMN QAT YEM',
    SDN: 'CAF EGY ERI ETH LBY SDS TCD', SDS: 'CAF COD ETH KEN SDN UGA', SEN: 'GIN GMB GNB MLI MRT',
    SOM: 'DJI ETH KEN', SRB: 'BGR BIH HRV HUN KOS MKD MNE ROU', SUR: 'BRA GUF GUY',
    SVK: 'AUT CZE HUN POL UKR', SVN: 'AUT HRV HUN ITA', SYR: 'IRQ ISR JOR LBN TUR',
    TCD: 'CAF CMR LBY NER NGA SDN', TGO: 'BEN BFA GHA', THA: 'KHM LAO MMR MYS',
    TJK: 'AFG CHN KGZ UZB', TKM: 'AFG IRN KAZ UZB', TUR: 'ARM AZE BGR GEO GRC IRN IRQ SYR',
    TZA: 'BDI COD KEN MOZ MWI RWA UGA ZMB', UGA: 'COD KEN RWA SDS TZA', UKR: 'BLR HUN MDA POL ROU RUS SVK',
    UZB: 'AFG KAZ KGZ TJK TKM', VEN: 'BRA COL GUY', VNM: 'CHN KHM LAO',
    ZAF: 'BWA LSO MOZ NAM SWZ ZWE', ZMB: 'AGO BWA COD MOZ MWI NAM TZA ZWE', ZWE: 'BWA MOZ ZAF ZMB',
};

const CAPITALS = {
    AFG: 'Kabul', AGO: 'Luanda', ALB: 'Tirana', AND: 'Andorra la Vella', ARE: 'Abu Dhabi', ARG: 'Buenos Aires', ARM: 'Yerevan', ATG: 'Saint John\'s',
    AUS: 'Canberra', AUT: 'Vienna', AZE: 'Baku', BDI: 'Gitega|Bujumbura', BEL: 'Brussels', BEN: 'Porto-Novo|Cotonou', BFA: 'Ouagadougou',
    BGD: 'Dhaka|Dacca', BGR: 'Sofia', BHR: 'Manama', BHS: 'Nassau', BIH: 'Sarajevo', BLR: 'Minsk', BLZ: 'Belmopan', BOL: 'Sucre|La Paz',
    BRA: 'Brasília', BRB: 'Bridgetown', BRN: 'Bandar Seri Begawan', BTN: 'Thimphu|Thimbu', BWA: 'Gaborone', CAF: 'Bangui', CAN: 'Ottawa',
    CHE: 'Bern|Berne', CHL: 'Santiago', CHN: 'Beijing|Peking', CIV: 'Yamoussoukro|Abidjan', CMR: 'Yaoundé', COD: 'Kinshasa', COG: 'Brazzaville',
    COL: 'Bogotá', COM: 'Moroni', CPV: 'Praia', CRI: 'San José', CUB: 'Havana', CYP: 'Nicosia', CZE: 'Prague', DEU: 'Berlin', DJI: 'Djibouti',
    DMA: 'Roseau', DNK: 'Copenhagen', DOM: 'Santo Domingo', DZA: 'Algiers', ECU: 'Quito', EGY: 'Cairo', ERI: 'Asmara', ESP: 'Madrid', EST: 'Tallinn',
    ETH: 'Addis Ababa', FIN: 'Helsinki', FJI: 'Suva', FRA: 'Paris', FSM: 'Palikir', GAB: 'Libreville', GBR: 'London', GEO: 'Tbilisi', GHA: 'Accra',
    GIN: 'Conakry', GMB: 'Banjul', GNB: 'Bissau', GNQ: 'Ciudad de la Paz|Malabo|Djibloho|Oyala', GRC: 'Athens', GRD: 'Saint George\'s',
    GTM: 'Guatemala City', GUY: 'Georgetown', HND: 'Tegucigalpa', HRV: 'Zagreb', HTI: 'Port-au-Prince', HUN: 'Budapest', IDN: 'Jakarta',
    IND: 'New Delhi|Delhi', IRL: 'Dublin', IRN: 'Tehran|Teheran', IRQ: 'Baghdad', ISL: 'Reykjavík', ISR: 'Jerusalem|Tel Aviv', ITA: 'Rome',
    JAM: 'Kingston', JOR: 'Amman', JPN: 'Tokyo', KAZ: 'Astana|Nur-Sultan', KEN: 'Nairobi', KGZ: 'Bishkek', KHM: 'Phnom Penh',
    KIR: 'Tarawa|South Tarawa', KNA: 'Basseterre', KOR: 'Seoul', KOS: 'Pristina', KWT: 'Kuwait City', LAO: 'Vientiane', LBN: 'Beirut',
    LBR: 'Monrovia', LBY: 'Tripoli', LCA: 'Castries', LIE: 'Vaduz', LKA: 'Sri Jayawardenepura Kotte|Kotte|Colombo', LSO: 'Maseru', LTU: 'Vilnius',
    LUX: 'Luxembourg|Luxembourg City', LVA: 'Riga', MAR: 'Rabat', MCO: 'Monaco|Monaco-Ville', MDA: 'Chișinău|Kishinev', MDG: 'Antananarivo',
    MDV: 'Malé', MEX: 'Mexico City', MHL: 'Majuro', MKD: 'Skopje', MLI: 'Bamako', MLT: 'Valletta', MMR: 'Naypyidaw|Nay Pyi Taw|Yangon|Rangoon',
    MNE: 'Podgorica', MNG: 'Ulaanbaatar|Ulan Bator', MOZ: 'Maputo', MRT: 'Nouakchott', MUS: 'Port Louis', MWI: 'Lilongwe',
    MYS: 'Kuala Lumpur|KL|Putrajaya', NAM: 'Windhoek', NER: 'Niamey', NGA: 'Abuja', NIC: 'Managua', NLD: 'Amsterdam|The Hague', NOR: 'Oslo',
    NPL: 'Kathmandu', NRU: 'Yaren', NZL: 'Wellington', OMN: 'Muscat', PAK: 'Islamabad', PAN: 'Panama City', PER: 'Lima', PHL: 'Manila',
    PLW: 'Ngerulmud|Melekeok', PNG: 'Port Moresby', POL: 'Warsaw', PRK: 'Pyongyang', PRT: 'Lisbon', PRY: 'Asunción', PSX: 'Ramallah|East Jerusalem',
    QAT: 'Doha', ROU: 'Bucharest', RUS: 'Moscow', RWA: 'Kigali', SAU: 'Riyadh', SDN: 'Khartoum', SDS: 'Juba', SEN: 'Dakar', SGP: 'Singapore',
    SLB: 'Honiara', SLE: 'Freetown', SLV: 'San Salvador', SMR: 'San Marino', SOM: 'Mogadishu', SRB: 'Belgrade', STP: 'São Tomé', SUR: 'Paramaribo',
    SVK: 'Bratislava', SVN: 'Ljubljana', SWE: 'Stockholm', SWZ: 'Mbabane|Lobamba', SYC: 'Victoria', SYR: 'Damascus', TCD: 'N\'Djamena', TGO: 'Lomé',
    THA: 'Bangkok|Krung Thep', TJK: 'Dushanbe', TKM: 'Ashgabat', TLS: 'Dili', TON: 'Nuku\'alofa', TTO: 'Port of Spain', TUN: 'Tunis', TUR: 'Ankara',
    TUV: 'Funafuti', TWN: 'Taipei', TZA: 'Dodoma|Dar es Salaam', UGA: 'Kampala', UKR: 'Kyiv|Kiev', URY: 'Montevideo',
    USA: 'Washington, D.C.|Washington', UZB: 'Tashkent', VAT: 'Vatican City|Vatican', VCT: 'Kingstown', VEN: 'Caracas', VNM: 'Hanoi',
    VUT: 'Port Vila', WSM: 'Apia', YEM: 'Sanaa', ZAF: 'Pretoria|Cape Town|Bloemfontein', ZMB: 'Lusaka', ZWE: 'Harare',
};

const SETS = [
  { id: 'us-states', title: 'US states', what: 'US states', each: 6, names: `
    Alabama; Alaska; Arizona; Arkansas; California; Colorado; Connecticut; Delaware; Florida; Georgia; Hawaii; Idaho; Illinois; Indiana; Iowa; Kansas;
    Kentucky; Louisiana; Maine; Maryland; Massachusetts; Michigan; Minnesota; Mississippi; Missouri; Montana; Nebraska; Nevada; New Hampshire; New Jersey;
    New Mexico; New York; North Carolina; North Dakota; Ohio; Oklahoma; Oregon; Pennsylvania; Rhode Island; South Carolina; South Dakota; Tennessee;
    Texas; Utah; Vermont; Virginia; Washington; West Virginia; Wisconsin; Wyoming` },
  { id: 'europe', title: 'Europe', what: 'European countries', each: 6.5, codes: 'ALB AND AUT BLR BEL BIH BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ITA KOS LVA LIE LTU LUX MLT MDA MCO MNE NLD MKD NOR POL PRT ROU RUS SMR SRB SVK SVN ESP SWE CHE UKR GBR VAT',
    note: 'Turkey, Georgia, Armenia and Azerbaijan are left out. Cyprus, Kosovo and Vatican City are in.' },
  { id: 'english-counties', title: 'English counties', what: 'English counties', each: 7.5, others: 'Yorkshire; West Riding; Berwickshire', note: 'These are the 48 ceremonial counties.', names: `
    Bedfordshire=Beds; Berkshire=Berks; Bristol=City of Bristol; Buckinghamshire=Bucks; Cambridgeshire=Cambs; Cheshire;
    City of London=The City|Square Mile; Cornwall; Cumbria; Derbyshire; Devon=Devonshire; Dorset=Dorsetshire; Durham=County Durham|Co Durham;
    East Riding of Yorkshire=East Riding|East Yorkshire; East Sussex; Essex; Gloucestershire=Glos; Greater London=London; Greater Manchester=Manchester;
    Hampshire=Hants; Herefordshire; Hertfordshire=Herts; Isle of Wight; Kent; Lancashire=Lancs; Leicestershire=Leics; Lincolnshire=Lincs; Merseyside;
    Norfolk; North Yorkshire; Northamptonshire=Northants; Northumberland; Nottinghamshire=Notts; Oxfordshire=Oxon; Rutland; Shropshire=Salop;
    Somerset=Somersetshire; South Yorkshire; Staffordshire=Staffs; Suffolk; Surrey; Tyne and Wear=Tyneside; Warwickshire; West Midlands; West Sussex;
    West Yorkshire; Wiltshire=Wilts; Worcestershire=Worcs` },
  { id: 'tectonic-plates', title: 'Tectonic plates', what: 'tectonic plates', each: 7.5, note: 'The 16 largest plates. Smaller ones are joined to a neighbour.', names: `
    African=Africa|Nubian|African Plate; Antarctic=Antarctica|Antarctic Plate; Arabian=Arabia|Arabian Plate; Australian=Australia|Indo-
    Australian|Australian Plate; Caribbean=Caribbean Plate; Cocos=Cocos Plate; Eurasian=Eurasia|Eurasian Plate; Indian=India|Indian Plate;
    Juan de Fuca=Juan de Fuca Plate; Nazca=Nazca Plate; North American=North America|North American Plate; Pacific=Pacific Plate;
    Philippine Sea=Philippine|Philippines|Philippine Plate|Philippine Sea Plate; Scotia=Scotia Plate; Somali=Somalia|Somalian|Somali Plate;
    South American=South America|South American Plate` },
  { id: 'capitals', title: 'Capital cities', what: 'capital cities', each: 5, capitals: CAPITALS, others: 'Port Said', note: 'Every country on the map lights up with its capital. Where a country has more than one, any of them counts.' },
  { id: 'rivers', title: 'Major rivers', what: 'major rivers', each: 7.5, river: true, others: 'Volta', note: 'Some of the longest and best-known rivers.', names: `
    Amazon=Amazonas; Amu Darya=Oxus; Amur=Heilong Jiang; Brahmaputra; Colorado; Columbia; Congo=Zaire; Danube=Donau; Darling; Dnieper=Dnipro; Don; Elbe=Labe;
    Euphrates; Ganges=Ganga; Indus; Irrawaddy=Ayeyarwady; Irtysh; Lena; Limpopo; Loire; Mackenzie; Magdalena; Mekong; Mississippi; Missouri; Murray; Niger; Nile;
    Ob; Ohio; Orange; Orinoco; Paraguay; Paraná; Rhine=Rhein; Rhône; Rio Grande=Rio Bravo; Salween=Nu; São Francisco; Seine; St Lawrence; Syr Darya=Jaxartes; Tigris; Ural;
    Vistula=Wisla; Volga; Yangtze=Yangtse|Chang Jiang|Yangzi; Yellow=Huang He|Hwang Ho|Huanghe; Yenisei=Yenisey; Yukon; Zambezi` },
  { id: 'borders', title: 'Bordering countries', what: 'neighbours', each: 10, around: NEIGHBOURS, note: 'Land borders only, not counting those of overseas territories.' },
];
return { COUNTRIES, TERRITORIES, SETS };
})();
