"""What is special about each place in the game. build.py and hills.py know everything else.

Needed: name, bbox, metro, bridges, landmarks, quota, west_share. The rest is for places that OpenStreetMap
describes less fully than a capital.
"""

BUDAPEST = {
    'name': 'Budapest',
    'bbox': (47.4840, 19.0200, 47.5160, 19.0860),  # south, west, north, east
    # Metro lines as ordered station names. Lines run in tunnels: M2 crosses under the river.
    'metro': {
        'M1': ['Vörösmarty tér', 'Deák Ferenc tér', 'Bajcsy-Zsilinszky út', 'Opera', 'Oktogon', 'Vörösmarty utca',
               'Kodály körönd', 'Bajza utca', 'Hősök tere'],
        'M2': ['Déli pályaudvar', 'Széll Kálmán tér', 'Batthyány tér', 'Kossuth Lajos tér', 'Deák Ferenc tér', 'Astoria',
               'Blaha Lujza tér', 'Keleti pályaudvar'],
        'M3': ['Nyugati pályaudvar', 'Arany János utca', 'Deák Ferenc tér', 'Ferenciek tere', 'Kálvin tér', 'Corvin-negyed'],
        'M4': ['Fővám tér', 'Kálvin tér', 'Rákóczi tér', 'II. János Pál pápa tér', 'Keleti pályaudvar'],
    },
    'bridges': ['Margit híd', 'Széchenyi lánchíd', 'Erzsébet híd', 'Szabadság híd'],
    'landmarks': {'Országház': 'Parliament', 'Magyar Állami Operaház': 'Opera', 'Szent István-bazilika': 'Basilica',
                  'Budavári Palota': 'Castle', 'Citadella': 'Citadel', 'Magyar Nemzeti Múzeum': 'National Museum',
                  'Központi Vásárcsarnok': 'Great Market Hall', 'Nagy zsinagóga': 'Great Synagogue',
                  'Mátyás-templom': 'Matthias Church'},
    # How many sites of each kind, and the least share of them west of the river.
    'quota': {'money': 22, 'food': 22, 'fuel': 20, 'metal': 20, 'comms': 12, 'police': 10, 'museum': 14, 'gov': 14, 'hotel': 14},
    'west_share': 0.34,
}

# A village on both sides of a stream. It has a bus instead of a metro, long streets with few crossings, and
# hardly any building whose use is in OpenStreetMap.
BATOROVE_KOSIHY = {
    'name': 'Bátorove Kosihy',
    'bbox': (47.8195, 18.3930, 47.8480, 18.4385),
    'metro': {'Bus': ['Mikulášov Sad', 'Novovieska', 'Töröttő', 'Hlavné námestie', 'OD Fényes', 'Rohamtér', 'Pumpa']},
    # What the bus stops are called in OpenStreetMap, and here.
    'stops': {'Bátorove Kosihy,Mikulášov Sad': 'Mikulášov Sad', 'Bátorove Kosihy,,Novovieska': 'Novovieska',
              'Bátorove Kosihy,,Töröttő': 'Töröttő', 'Bátorove Kosihy,,hl.nám.': 'Hlavné námestie',
              'Bátorove Kosihy,,OD Fényes': 'OD Fényes', 'Bátorove Kosihy,,Rohamtér': 'Rohamtér',
              'Bátorove Kosihy,,pumpa': 'Pumpa'},
    # The three streets across the stream. The bridges have no names, so they are called after where they are.
    'bridges': ['Obchodná bridge', 'Middle bridge', 'Jazerná bridge'],
    'bridge_ways': {484221401: 'Obchodná bridge', 325405148: 'Middle bridge', 484226861: 'Jazerná bridge'},
    'landmarks': {'Kostol Navštívenia Panny Márie': 'Catholic church'},
    'marks': [('man_made', 'water_tower', 'Water tower')],
    'quota': {'money': 9, 'food': 9, 'fuel': 8, 'metal': 8, 'comms': 5, 'police': 4, 'museum': 6, 'gov': 6, 'hotel': 6},
    'west_share': 0.45,
    # Name of the stream and how wide to draw it, in metres. The real one is narrower.
    'streams': {'Vojnický potok': 9},
    'roads': {'track': 0, 'service': 1},
    'split': 120,  # A street without a crossing gets a place to stop about every so many metres.
    'keys': ('man_made',),
    'kinds': {'food': {'agrarian'}, 'comms': {'tower'}},
    'snap': 40,
    'name_within': 150,
    'parks': [('landuse', 'meadow'), ('landuse', 'village_green'), ('landuse', 'cemetery'), ('natural', 'scrub'), ('leisure', 'pitch')],
    # From this footprint up, an ordinary building may play a bank or a museum. Nobody says it is one.
    'stand_in': 130,
    # House numbers. The municipal office is an office in the game too.
    'known': {'873': 'gov'},
    # Never part of the game (R-4), although OpenStreetMap does not say what they are: the schools (889, 892, 35,
    # with 899 and 1792 on their grounds), the kindergartens in Lúčky (598, 599) and in Malá (977 or 983).
    # The health centre, the pharmacy and the day centre belong here as well, once somebody knows their numbers.
    'protected': {'889', '892', '35', '899', '1792', '598', '599', '977', '983'},
    'levels': {'apartments': 4, 'church': 4, 'commercial': 2, 'office': 2},
    'storeys': (1.6, 1.4),
}

CITIES = {'budapest': BUDAPEST, 'batorove-kosihy': BATOROVE_KOSIHY}
