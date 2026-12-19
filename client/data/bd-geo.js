/**
 * Bangladesh district & upazila data for the donor-search selectors.
 *
 * Source: github.com/nuhil/bangladesh-geocode (districts.json /
 * upazilas.json), trimmed to id + English name and sorted alphabetically.
 * Upazilas link back to their district via `districtId`, so the upazila
 * dropdown stays dependent on the chosen district (see upazilasForDistrict).
 *
 * Regenerate: node scripts not kept in the repo — the file is committed.
 */

/** All 64 districts: { id, name } (alphabetical). */
export const DISTRICTS = [
  {
    "id": "28",
    "name": "Bagerhat"
  },
  {
    "id": "11",
    "name": "Bandarban"
  },
  {
    "id": "35",
    "name": "Barguna"
  },
  {
    "id": "33",
    "name": "Barishal"
  },
  {
    "id": "34",
    "name": "Bhola"
  },
  {
    "id": "14",
    "name": "Bogura"
  },
  {
    "id": "3",
    "name": "Brahmanbaria"
  },
  {
    "id": "6",
    "name": "Chandpur"
  },
  {
    "id": "18",
    "name": "Chapainababganj"
  },
  {
    "id": "8",
    "name": "Chattogram"
  },
  {
    "id": "24",
    "name": "Chuadanga"
  },
  {
    "id": "9",
    "name": "Cox's Bazar"
  },
  {
    "id": "1",
    "name": "Cumilla"
  },
  {
    "id": "47",
    "name": "Dhaka"
  },
  {
    "id": "54",
    "name": "Dinajpur"
  },
  {
    "id": "52",
    "name": "Faridpur"
  },
  {
    "id": "2",
    "name": "Feni"
  },
  {
    "id": "57",
    "name": "Gaibandha"
  },
  {
    "id": "41",
    "name": "Gazipur"
  },
  {
    "id": "51",
    "name": "Gopalganj"
  },
  {
    "id": "38",
    "name": "Habiganj"
  },
  {
    "id": "63",
    "name": "Jamalpur"
  },
  {
    "id": "20",
    "name": "Jashore"
  },
  {
    "id": "30",
    "name": "Jhalokati"
  },
  {
    "id": "29",
    "name": "Jhenaidah"
  },
  {
    "id": "17",
    "name": "Joypurhat"
  },
  {
    "id": "10",
    "name": "Khagrachhari"
  },
  {
    "id": "27",
    "name": "Khulna"
  },
  {
    "id": "45",
    "name": "Kishoreganj"
  },
  {
    "id": "60",
    "name": "Kurigram"
  },
  {
    "id": "25",
    "name": "Kushtia"
  },
  {
    "id": "7",
    "name": "Lakshmipur"
  },
  {
    "id": "55",
    "name": "Lalmonirhat"
  },
  {
    "id": "50",
    "name": "Madaripur"
  },
  {
    "id": "26",
    "name": "Magura"
  },
  {
    "id": "46",
    "name": "Manikganj"
  },
  {
    "id": "22",
    "name": "Meherpur"
  },
  {
    "id": "37",
    "name": "Moulvibazar"
  },
  {
    "id": "48",
    "name": "Munshiganj"
  },
  {
    "id": "62",
    "name": "Mymensingh"
  },
  {
    "id": "19",
    "name": "Naogaon"
  },
  {
    "id": "23",
    "name": "Narail"
  },
  {
    "id": "43",
    "name": "Narayanganj"
  },
  {
    "id": "40",
    "name": "Narsingdi"
  },
  {
    "id": "16",
    "name": "Natore"
  },
  {
    "id": "64",
    "name": "Netrakona"
  },
  {
    "id": "56",
    "name": "Nilphamari"
  },
  {
    "id": "5",
    "name": "Noakhali"
  },
  {
    "id": "13",
    "name": "Pabna"
  },
  {
    "id": "53",
    "name": "Panchagarh"
  },
  {
    "id": "31",
    "name": "Patuakhali"
  },
  {
    "id": "32",
    "name": "Pirojpur"
  },
  {
    "id": "49",
    "name": "Rajbari"
  },
  {
    "id": "15",
    "name": "Rajshahi"
  },
  {
    "id": "4",
    "name": "Rangamati"
  },
  {
    "id": "59",
    "name": "Rangpur"
  },
  {
    "id": "21",
    "name": "Satkhira"
  },
  {
    "id": "42",
    "name": "Shariatpur"
  },
  {
    "id": "61",
    "name": "Sherpur"
  },
  {
    "id": "12",
    "name": "Sirajganj"
  },
  {
    "id": "39",
    "name": "Sunamganj"
  },
  {
    "id": "36",
    "name": "Sylhet"
  },
  {
    "id": "44",
    "name": "Tangail"
  },
  {
    "id": "58",
    "name": "Thakurgaon"
  }
];

/** All upazilas: { id, districtId, name } (alphabetical). */
export const UPAZILAS = [
  {
    "id": "172",
    "districtId": "20",
    "name": "Abhaynagar"
  },
  {
    "id": "127",
    "districtId": "14",
    "name": "Adamdighi"
  },
  {
    "id": "11",
    "districtId": "1",
    "name": "Adarsha Sadar"
  },
  {
    "id": "421",
    "districtId": "55",
    "name": "Aditmari"
  },
  {
    "id": "255",
    "districtId": "33",
    "name": "Agailjhara"
  },
  {
    "id": "294",
    "districtId": "38",
    "name": "Ajmiriganj"
  },
  {
    "id": "29",
    "districtId": "3",
    "name": "Akhaura"
  },
  {
    "id": "150",
    "districtId": "17",
    "name": "Akkelpur"
  },
  {
    "id": "193",
    "districtId": "24",
    "name": "Alamdanga"
  },
  {
    "id": "391",
    "districtId": "52",
    "name": "Alfadanga"
  },
  {
    "id": "98",
    "districtId": "11",
    "name": "Alikadam"
  },
  {
    "id": "266",
    "districtId": "35",
    "name": "Amtali"
  },
  {
    "id": "72",
    "districtId": "8",
    "name": "Anwara"
  },
  {
    "id": "328",
    "districtId": "43",
    "name": "Araihazar"
  },
  {
    "id": "179",
    "districtId": "21",
    "name": "Ashashuni"
  },
  {
    "id": "28",
    "districtId": "3",
    "name": "Ashuganj"
  },
  {
    "id": "118",
    "districtId": "13",
    "name": "Atgharia"
  },
  {
    "id": "402",
    "districtId": "53",
    "name": "Atowari"
  },
  {
    "id": "485",
    "districtId": "64",
    "name": "Atpara"
  },
  {
    "id": "166",
    "districtId": "19",
    "name": "Atrai"
  },
  {
    "id": "355",
    "districtId": "45",
    "name": "Austagram"
  },
  {
    "id": "251",
    "districtId": "33",
    "name": "Babuganj"
  },
  {
    "id": "161",
    "districtId": "19",
    "name": "Badalgachhi"
  },
  {
    "id": "443",
    "districtId": "59",
    "name": "Badarganj"
  },
  {
    "id": "146",
    "districtId": "16",
    "name": "Bagatipara"
  },
  {
    "id": "216",
    "districtId": "28",
    "name": "Bagerhat Sadar"
  },
  {
    "id": "139",
    "districtId": "15",
    "name": "Bagha"
  },
  {
    "id": "36",
    "districtId": "4",
    "name": "Baghaichhari"
  },
  {
    "id": "173",
    "districtId": "20",
    "name": "Bagharpara"
  },
  {
    "id": "142",
    "districtId": "15",
    "name": "Bagmara"
  },
  {
    "id": "293",
    "districtId": "38",
    "name": "Bahubal"
  },
  {
    "id": "354",
    "districtId": "45",
    "name": "Bajitpur"
  },
  {
    "id": "250",
    "districtId": "33",
    "name": "Bakerganj"
  },
  {
    "id": "481",
    "districtId": "63",
    "name": "Bakshiganj"
  },
  {
    "id": "272",
    "districtId": "36",
    "name": "Balaganj"
  },
  {
    "id": "439",
    "districtId": "58",
    "name": "Baliadangi"
  },
  {
    "id": "379",
    "districtId": "49",
    "name": "Baliakandi"
  },
  {
    "id": "269",
    "districtId": "35",
    "name": "Bamna"
  },
  {
    "id": "253",
    "districtId": "33",
    "name": "Banaripara"
  },
  {
    "id": "31",
    "districtId": "3",
    "name": "Banchharampur"
  },
  {
    "id": "329",
    "districtId": "43",
    "name": "Bandar"
  },
  {
    "id": "97",
    "districtId": "11",
    "name": "Bandarban Sadar"
  },
  {
    "id": "295",
    "districtId": "38",
    "name": "Baniachong"
  },
  {
    "id": "70",
    "districtId": "8",
    "name": "Banshkhali"
  },
  {
    "id": "145",
    "districtId": "16",
    "name": "Baraigram"
  },
  {
    "id": "285",
    "districtId": "37",
    "name": "Baralekha"
  },
  {
    "id": "267",
    "districtId": "35",
    "name": "Barguna Sadar"
  },
  {
    "id": "482",
    "districtId": "64",
    "name": "Barhatta"
  },
  {
    "id": "249",
    "districtId": "33",
    "name": "Barishal Sadar (Kotwali)"
  },
  {
    "id": "37",
    "districtId": "4",
    "name": "Barkal"
  },
  {
    "id": "2",
    "districtId": "1",
    "name": "Barura"
  },
  {
    "id": "333",
    "districtId": "44",
    "name": "Basail"
  },
  {
    "id": "212",
    "districtId": "27",
    "name": "Batiaghata"
  },
  {
    "id": "234",
    "districtId": "31",
    "name": "Bauphal"
  },
  {
    "id": "273",
    "districtId": "36",
    "name": "Beanibazar"
  },
  {
    "id": "45",
    "districtId": "5",
    "name": "Begumganj"
  },
  {
    "id": "311",
    "districtId": "40",
    "name": "Belabo"
  },
  {
    "id": "40",
    "districtId": "4",
    "name": "Belaichhari"
  },
  {
    "id": "104",
    "districtId": "12",
    "name": "Belkuchi"
  },
  {
    "id": "117",
    "districtId": "13",
    "name": "Bera"
  },
  {
    "id": "268",
    "districtId": "35",
    "name": "Betagi"
  },
  {
    "id": "347",
    "districtId": "45",
    "name": "Bhairab"
  },
  {
    "id": "464",
    "districtId": "62",
    "name": "Bhaluka"
  },
  {
    "id": "246",
    "districtId": "32",
    "name": "Bhandaria"
  },
  {
    "id": "395",
    "districtId": "52",
    "name": "Bhanga"
  },
  {
    "id": "115",
    "districtId": "13",
    "name": "Bhangura"
  },
  {
    "id": "326",
    "districtId": "42",
    "name": "Bhedarganj"
  },
  {
    "id": "201",
    "districtId": "25",
    "name": "Bheramara"
  },
  {
    "id": "259",
    "districtId": "34",
    "name": "Bhola Sadar"
  },
  {
    "id": "158",
    "districtId": "18",
    "name": "Bholahat"
  },
  {
    "id": "334",
    "districtId": "44",
    "name": "Bhuanpur"
  },
  {
    "id": "450",
    "districtId": "60",
    "name": "Bhurungamari"
  },
  {
    "id": "32",
    "districtId": "3",
    "name": "Bijoynagar"
  },
  {
    "id": "407",
    "districtId": "54",
    "name": "Birampur"
  },
  {
    "id": "405",
    "districtId": "54",
    "name": "Birganj"
  },
  {
    "id": "415",
    "districtId": "54",
    "name": "Birol"
  },
  {
    "id": "302",
    "districtId": "39",
    "name": "Bishwambharpur"
  },
  {
    "id": "274",
    "districtId": "36",
    "name": "Bishwanath"
  },
  {
    "id": "71",
    "districtId": "8",
    "name": "Boalkhali"
  },
  {
    "id": "392",
    "districtId": "52",
    "name": "Boalmari"
  },
  {
    "id": "409",
    "districtId": "54",
    "name": "Bochaganj"
  },
  {
    "id": "401",
    "districtId": "53",
    "name": "Boda"
  },
  {
    "id": "123",
    "districtId": "14",
    "name": "Bogura Sadar"
  },
  {
    "id": "260",
    "districtId": "34",
    "name": "Borhanuddin"
  },
  {
    "id": "24",
    "districtId": "3",
    "name": "Brahmanbaria Sadar"
  },
  {
    "id": "3",
    "districtId": "1",
    "name": "Brahmanpara"
  },
  {
    "id": "16",
    "districtId": "1",
    "name": "Burichang"
  },
  {
    "id": "81",
    "districtId": "9",
    "name": "Chakaria"
  },
  {
    "id": "73",
    "districtId": "8",
    "name": "Chandanaish"
  },
  {
    "id": "4",
    "districtId": "1",
    "name": "Chandina"
  },
  {
    "id": "55",
    "districtId": "6",
    "name": "Chandpur Sadar"
  },
  {
    "id": "155",
    "districtId": "18",
    "name": "Chapainawabganj Sadar"
  },
  {
    "id": "396",
    "districtId": "52",
    "name": "Char Bhadrasan"
  },
  {
    "id": "261",
    "districtId": "34",
    "name": "Charfasson"
  },
  {
    "id": "137",
    "districtId": "15",
    "name": "Charghat"
  },
  {
    "id": "50",
    "districtId": "5",
    "name": "Chatkhil"
  },
  {
    "id": "119",
    "districtId": "13",
    "name": "Chatmohar"
  },
  {
    "id": "5",
    "districtId": "1",
    "name": "Chauddagram"
  },
  {
    "id": "174",
    "districtId": "20",
    "name": "Chaugachha"
  },
  {
    "id": "18",
    "districtId": "2",
    "name": "Chhagalnaiya"
  },
  {
    "id": "303",
    "districtId": "39",
    "name": "Chhatak"
  },
  {
    "id": "454",
    "districtId": "60",
    "name": "Chilmari"
  },
  {
    "id": "416",
    "districtId": "54",
    "name": "Chirirbandar"
  },
  {
    "id": "223",
    "districtId": "28",
    "name": "Chitalmari"
  },
  {
    "id": "105",
    "districtId": "12",
    "name": "Chouhali"
  },
  {
    "id": "192",
    "districtId": "24",
    "name": "Chuadanga Sadar"
  },
  {
    "id": "297",
    "districtId": "38",
    "name": "Chunarughat"
  },
  {
    "id": "44",
    "districtId": "5",
    "name": "Companiganj"
  },
  {
    "id": "275",
    "districtId": "36",
    "name": "Companiganj"
  },
  {
    "id": "80",
    "districtId": "9",
    "name": "Coxs Bazar Sadar"
  },
  {
    "id": "213",
    "districtId": "27",
    "name": "Dacope"
  },
  {
    "id": "23",
    "districtId": "2",
    "name": "Daganbhuiyan"
  },
  {
    "id": "283",
    "districtId": "36",
    "name": "Dakkhin Surma"
  },
  {
    "id": "327",
    "districtId": "42",
    "name": "Damudya"
  },
  {
    "id": "194",
    "districtId": "24",
    "name": "Damurhuda"
  },
  {
    "id": "494",
    "districtId": "50",
    "name": "Dasar"
  },
  {
    "id": "237",
    "districtId": "31",
    "name": "Dashmina"
  },
  {
    "id": "6",
    "districtId": "1",
    "name": "Daudkandi"
  },
  {
    "id": "262",
    "districtId": "34",
    "name": "Daulatkhan"
  },
  {
    "id": "200",
    "districtId": "25",
    "name": "Daulatpur"
  },
  {
    "id": "363",
    "districtId": "46",
    "name": "Daulatpur"
  },
  {
    "id": "180",
    "districtId": "21",
    "name": "Debhata"
  },
  {
    "id": "1",
    "districtId": "1",
    "name": "Debidwar"
  },
  {
    "id": "400",
    "districtId": "53",
    "name": "Debiganj"
  },
  {
    "id": "335",
    "districtId": "44",
    "name": "Delduar"
  },
  {
    "id": "310",
    "districtId": "39",
    "name": "Derai"
  },
  {
    "id": "478",
    "districtId": "63",
    "name": "Dewanganj"
  },
  {
    "id": "163",
    "districtId": "19",
    "name": "Dhamoirhat"
  },
  {
    "id": "366",
    "districtId": "47",
    "name": "Dhamrai"
  },
  {
    "id": "344",
    "districtId": "44",
    "name": "Dhanbari"
  },
  {
    "id": "307",
    "districtId": "39",
    "name": "Dharmapasha"
  },
  {
    "id": "467",
    "districtId": "62",
    "name": "Dhobaura"
  },
  {
    "id": "130",
    "districtId": "14",
    "name": "Dhunat"
  },
  {
    "id": "208",
    "districtId": "27",
    "name": "Dighalia"
  },
  {
    "id": "89",
    "districtId": "10",
    "name": "Dighinala"
  },
  {
    "id": "424",
    "districtId": "56",
    "name": "Dimla"
  },
  {
    "id": "412",
    "districtId": "54",
    "name": "Dinajpur Sadar"
  },
  {
    "id": "369",
    "districtId": "47",
    "name": "Dohar"
  },
  {
    "id": "423",
    "districtId": "56",
    "name": "Domar"
  },
  {
    "id": "305",
    "districtId": "39",
    "name": "Dowarabazar"
  },
  {
    "id": "236",
    "districtId": "31",
    "name": "Dumki"
  },
  {
    "id": "211",
    "districtId": "27",
    "name": "Dumuria"
  },
  {
    "id": "126",
    "districtId": "14",
    "name": "Dupchachia"
  },
  {
    "id": "135",
    "districtId": "15",
    "name": "Durgapur"
  },
  {
    "id": "483",
    "districtId": "64",
    "name": "Durgapur"
  },
  {
    "id": "492",
    "districtId": "9",
    "name": "Eidgaon"
  },
  {
    "id": "215",
    "districtId": "28",
    "name": "Fakirhat"
  },
  {
    "id": "59",
    "districtId": "6",
    "name": "Faridganj"
  },
  {
    "id": "121",
    "districtId": "13",
    "name": "Faridpur"
  },
  {
    "id": "390",
    "districtId": "52",
    "name": "Faridpur Sadar"
  },
  {
    "id": "77",
    "districtId": "8",
    "name": "Fatikchhari"
  },
  {
    "id": "276",
    "districtId": "36",
    "name": "Fenchuganj"
  },
  {
    "id": "19",
    "districtId": "2",
    "name": "Feni Sadar"
  },
  {
    "id": "411",
    "districtId": "54",
    "name": "Fulbari"
  },
  {
    "id": "462",
    "districtId": "62",
    "name": "Fulbaria"
  },
  {
    "id": "434",
    "districtId": "57",
    "name": "Fulchhari"
  },
  {
    "id": "21",
    "districtId": "2",
    "name": "Fulgazi"
  },
  {
    "id": "468",
    "districtId": "62",
    "name": "Fulpur"
  },
  {
    "id": "131",
    "districtId": "14",
    "name": "Gabtali"
  },
  {
    "id": "471",
    "districtId": "62",
    "name": "Gafargaon"
  },
  {
    "id": "429",
    "districtId": "57",
    "name": "Gaibandha Sadar"
  },
  {
    "id": "240",
    "districtId": "31",
    "name": "Galachipa"
  },
  {
    "id": "441",
    "districtId": "59",
    "name": "Gangachara"
  },
  {
    "id": "188",
    "districtId": "22",
    "name": "Gangni"
  },
  {
    "id": "254",
    "districtId": "33",
    "name": "Gaurnadi"
  },
  {
    "id": "374",
    "districtId": "48",
    "name": "Gazaria"
  },
  {
    "id": "320",
    "districtId": "41",
    "name": "Gazipur Sadar"
  },
  {
    "id": "336",
    "districtId": "44",
    "name": "Ghatail"
  },
  {
    "id": "361",
    "districtId": "46",
    "name": "Ghior"
  },
  {
    "id": "406",
    "districtId": "54",
    "name": "Ghoraghat"
  },
  {
    "id": "377",
    "districtId": "49",
    "name": "Goalanda"
  },
  {
    "id": "432",
    "districtId": "57",
    "name": "Gobindaganj"
  },
  {
    "id": "140",
    "districtId": "15",
    "name": "Godagari"
  },
  {
    "id": "277",
    "districtId": "36",
    "name": "Golapganj"
  },
  {
    "id": "156",
    "districtId": "18",
    "name": "Gomastapur"
  },
  {
    "id": "385",
    "districtId": "51",
    "name": "Gopalganj Sadar"
  },
  {
    "id": "337",
    "districtId": "44",
    "name": "Gopalpur"
  },
  {
    "id": "325",
    "districtId": "42",
    "name": "Gosairhat"
  },
  {
    "id": "470",
    "districtId": "62",
    "name": "Gouripur"
  },
  {
    "id": "278",
    "districtId": "36",
    "name": "Gowainghat"
  },
  {
    "id": "96",
    "districtId": "10",
    "name": "Guimara"
  },
  {
    "id": "148",
    "districtId": "16",
    "name": "Gurudaspur"
  },
  {
    "id": "298",
    "districtId": "38",
    "name": "Habiganj Sadar"
  },
  {
    "id": "52",
    "districtId": "6",
    "name": "Haimchar"
  },
  {
    "id": "57",
    "districtId": "6",
    "name": "Hajiganj"
  },
  {
    "id": "413",
    "districtId": "54",
    "name": "Hakimpur"
  },
  {
    "id": "469",
    "districtId": "62",
    "name": "Haluaghat"
  },
  {
    "id": "226",
    "districtId": "29",
    "name": "Harinakundu"
  },
  {
    "id": "438",
    "districtId": "58",
    "name": "Haripur"
  },
  {
    "id": "358",
    "districtId": "46",
    "name": "Harirampur"
  },
  {
    "id": "76",
    "districtId": "8",
    "name": "Hathazari"
  },
  {
    "id": "419",
    "districtId": "55",
    "name": "Hatibandha"
  },
  {
    "id": "46",
    "districtId": "5",
    "name": "Hatiya"
  },
  {
    "id": "258",
    "districtId": "33",
    "name": "Hijla"
  },
  {
    "id": "7",
    "districtId": "1",
    "name": "Homna"
  },
  {
    "id": "349",
    "districtId": "45",
    "name": "Hossainpur"
  },
  {
    "id": "245",
    "districtId": "32",
    "name": "Indurkani"
  },
  {
    "id": "114",
    "districtId": "13",
    "name": "Ishwardi"
  },
  {
    "id": "472",
    "districtId": "62",
    "name": "Ishwarganj"
  },
  {
    "id": "477",
    "districtId": "63",
    "name": "Islampur"
  },
  {
    "id": "345",
    "districtId": "45",
    "name": "Itna"
  },
  {
    "id": "304",
    "districtId": "39",
    "name": "Jagannathpur"
  },
  {
    "id": "279",
    "districtId": "36",
    "name": "Jaintapur"
  },
  {
    "id": "425",
    "districtId": "56",
    "name": "Jaldhaka"
  },
  {
    "id": "308",
    "districtId": "39",
    "name": "Jamalganj"
  },
  {
    "id": "475",
    "districtId": "63",
    "name": "Jamalpur Sadar"
  },
  {
    "id": "177",
    "districtId": "20",
    "name": "Jashore Sadar"
  },
  {
    "id": "230",
    "districtId": "30",
    "name": "Jhalokathi Sadar"
  },
  {
    "id": "224",
    "districtId": "29",
    "name": "Jhenaidah Sadar"
  },
  {
    "id": "461",
    "districtId": "61",
    "name": "Jhenaigati"
  },
  {
    "id": "175",
    "districtId": "20",
    "name": "Jhikargachha"
  },
  {
    "id": "195",
    "districtId": "24",
    "name": "Jibannagar"
  },
  {
    "id": "154",
    "districtId": "17",
    "name": "Joypurhat Sadar"
  },
  {
    "id": "41",
    "districtId": "4",
    "name": "Jurachhari"
  },
  {
    "id": "291",
    "districtId": "37",
    "name": "Juri"
  },
  {
    "id": "48",
    "districtId": "5",
    "name": "Kabirhat"
  },
  {
    "id": "53",
    "districtId": "6",
    "name": "Kachua"
  },
  {
    "id": "221",
    "districtId": "28",
    "name": "Kachua"
  },
  {
    "id": "122",
    "districtId": "14",
    "name": "Kahaloo"
  },
  {
    "id": "410",
    "districtId": "54",
    "name": "Kaharole"
  },
  {
    "id": "151",
    "districtId": "17",
    "name": "Kalai"
  },
  {
    "id": "238",
    "districtId": "31",
    "name": "Kalapara"
  },
  {
    "id": "181",
    "districtId": "21",
    "name": "Kalaroa"
  },
  {
    "id": "191",
    "districtId": "23",
    "name": "Kalia"
  },
  {
    "id": "318",
    "districtId": "41",
    "name": "Kaliakair"
  },
  {
    "id": "185",
    "districtId": "21",
    "name": "Kaliganj"
  },
  {
    "id": "227",
    "districtId": "29",
    "name": "Kaliganj"
  },
  {
    "id": "317",
    "districtId": "41",
    "name": "Kaliganj"
  },
  {
    "id": "418",
    "districtId": "55",
    "name": "Kaliganj"
  },
  {
    "id": "343",
    "districtId": "44",
    "name": "Kalihati"
  },
  {
    "id": "383",
    "districtId": "50",
    "name": "Kalkini"
  },
  {
    "id": "488",
    "districtId": "64",
    "name": "Kalmakanda"
  },
  {
    "id": "380",
    "districtId": "49",
    "name": "Kalukhali"
  },
  {
    "id": "286",
    "districtId": "37",
    "name": "Kamalganj"
  },
  {
    "id": "61",
    "districtId": "7",
    "name": "Kamalnagar"
  },
  {
    "id": "106",
    "districtId": "12",
    "name": "Kamarkhanda"
  },
  {
    "id": "280",
    "districtId": "36",
    "name": "Kanaighat"
  },
  {
    "id": "231",
    "districtId": "30",
    "name": "Kanthalia"
  },
  {
    "id": "319",
    "districtId": "41",
    "name": "Kapasia"
  },
  {
    "id": "34",
    "districtId": "4",
    "name": "Kaptai"
  },
  {
    "id": "353",
    "districtId": "45",
    "name": "Karimganj"
  },
  {
    "id": "79",
    "districtId": "8",
    "name": "Karnaphuli"
  },
  {
    "id": "25",
    "districtId": "3",
    "name": "Kasba"
  },
  {
    "id": "386",
    "districtId": "51",
    "name": "Kashiani"
  },
  {
    "id": "346",
    "districtId": "45",
    "name": "Katiadi"
  },
  {
    "id": "446",
    "districtId": "59",
    "name": "Kaunia"
  },
  {
    "id": "35",
    "districtId": "4",
    "name": "Kawkhali"
  },
  {
    "id": "244",
    "districtId": "32",
    "name": "Kawkhali"
  },
  {
    "id": "107",
    "districtId": "12",
    "name": "Kazipur"
  },
  {
    "id": "484",
    "districtId": "64",
    "name": "Kendua"
  },
  {
    "id": "367",
    "districtId": "47",
    "name": "Keraniganj"
  },
  {
    "id": "176",
    "districtId": "20",
    "name": "Keshabpur"
  },
  {
    "id": "88",
    "districtId": "10",
    "name": "Khagrachhari Sadar"
  },
  {
    "id": "487",
    "districtId": "64",
    "name": "Khaliajuri"
  },
  {
    "id": "414",
    "districtId": "54",
    "name": "Khansama"
  },
  {
    "id": "152",
    "districtId": "17",
    "name": "Khetlal"
  },
  {
    "id": "198",
    "districtId": "25",
    "name": "Khoksa"
  },
  {
    "id": "426",
    "districtId": "56",
    "name": "Kishoreganj"
  },
  {
    "id": "352",
    "districtId": "45",
    "name": "Kishoreganj Sadar"
  },
  {
    "id": "388",
    "districtId": "51",
    "name": "Kotalipara"
  },
  {
    "id": "228",
    "districtId": "29",
    "name": "Kotchandpur"
  },
  {
    "id": "214",
    "districtId": "27",
    "name": "Koyra"
  },
  {
    "id": "287",
    "districtId": "37",
    "name": "Kulaura"
  },
  {
    "id": "351",
    "districtId": "45",
    "name": "Kuliarchar"
  },
  {
    "id": "197",
    "districtId": "25",
    "name": "Kumarkhali"
  },
  {
    "id": "448",
    "districtId": "60",
    "name": "Kurigram Sadar"
  },
  {
    "id": "196",
    "districtId": "25",
    "name": "Kushtia Sadar"
  },
  {
    "id": "82",
    "districtId": "9",
    "name": "Kutubdia"
  },
  {
    "id": "296",
    "districtId": "38",
    "name": "Lakhai"
  },
  {
    "id": "91",
    "districtId": "10",
    "name": "Lakkhichhari"
  },
  {
    "id": "8",
    "districtId": "1",
    "name": "Laksam"
  },
  {
    "id": "60",
    "districtId": "7",
    "name": "Lakshmipur Sadar"
  },
  {
    "id": "17",
    "districtId": "1",
    "name": "Lalmai"
  },
  {
    "id": "265",
    "districtId": "34",
    "name": "Lalmohan"
  },
  {
    "id": "417",
    "districtId": "55",
    "name": "Lalmonirhat Sadar"
  },
  {
    "id": "147",
    "districtId": "16",
    "name": "Lalpur"
  },
  {
    "id": "101",
    "districtId": "11",
    "name": "Lama"
  },
  {
    "id": "38",
    "districtId": "4",
    "name": "Langadu"
  },
  {
    "id": "75",
    "districtId": "8",
    "name": "Lohagara"
  },
  {
    "id": "190",
    "districtId": "23",
    "name": "Lohagara"
  },
  {
    "id": "373",
    "districtId": "48",
    "name": "Louhajang"
  },
  {
    "id": "486",
    "districtId": "64",
    "name": "Madan"
  },
  {
    "id": "480",
    "districtId": "63",
    "name": "Madarganj"
  },
  {
    "id": "381",
    "districtId": "50",
    "name": "Madaripur Sadar"
  },
  {
    "id": "299",
    "districtId": "38",
    "name": "Madhabpur"
  },
  {
    "id": "397",
    "districtId": "52",
    "name": "Madhukhali"
  },
  {
    "id": "338",
    "districtId": "44",
    "name": "Madhupur"
  },
  {
    "id": "493",
    "districtId": "39",
    "name": "Madhyanagar"
  },
  {
    "id": "204",
    "districtId": "26",
    "name": "Magura Sadar"
  },
  {
    "id": "160",
    "districtId": "19",
    "name": "Mahadebpur"
  },
  {
    "id": "92",
    "districtId": "10",
    "name": "Mahalchhari"
  },
  {
    "id": "84",
    "districtId": "9",
    "name": "Maheshkhali"
  },
  {
    "id": "229",
    "districtId": "29",
    "name": "Maheshpur"
  },
  {
    "id": "165",
    "districtId": "19",
    "name": "Manda"
  },
  {
    "id": "93",
    "districtId": "10",
    "name": "Manikchhari"
  },
  {
    "id": "360",
    "districtId": "46",
    "name": "Manikganj Sadar"
  },
  {
    "id": "171",
    "districtId": "20",
    "name": "Manirampur"
  },
  {
    "id": "312",
    "districtId": "40",
    "name": "Manohardi"
  },
  {
    "id": "13",
    "districtId": "1",
    "name": "Manoharganj"
  },
  {
    "id": "247",
    "districtId": "32",
    "name": "Mathbaria"
  },
  {
    "id": "95",
    "districtId": "10",
    "name": "Matiranga"
  },
  {
    "id": "56",
    "districtId": "6",
    "name": "Matlab Dakkhin"
  },
  {
    "id": "58",
    "districtId": "6",
    "name": "Matlab Uttar"
  },
  {
    "id": "12",
    "districtId": "1",
    "name": "Meghna"
  },
  {
    "id": "256",
    "districtId": "33",
    "name": "Mehendiganj"
  },
  {
    "id": "187",
    "districtId": "22",
    "name": "Meherpur Sadar"
  },
  {
    "id": "476",
    "districtId": "63",
    "name": "Melandaha"
  },
  {
    "id": "199",
    "districtId": "25",
    "name": "Mirpur"
  },
  {
    "id": "67",
    "districtId": "8",
    "name": "Mirsarai"
  },
  {
    "id": "239",
    "districtId": "31",
    "name": "Mirzaganj"
  },
  {
    "id": "339",
    "districtId": "44",
    "name": "Mirzapur"
  },
  {
    "id": "356",
    "districtId": "45",
    "name": "Mithamain"
  },
  {
    "id": "444",
    "districtId": "59",
    "name": "Mithapukur"
  },
  {
    "id": "205",
    "districtId": "26",
    "name": "Mohammadpur"
  },
  {
    "id": "489",
    "districtId": "64",
    "name": "Mohanganj"
  },
  {
    "id": "136",
    "districtId": "15",
    "name": "Mohanpur"
  },
  {
    "id": "217",
    "districtId": "28",
    "name": "Mollahat"
  },
  {
    "id": "222",
    "districtId": "28",
    "name": "Mongla"
  },
  {
    "id": "263",
    "districtId": "34",
    "name": "Monpura"
  },
  {
    "id": "220",
    "districtId": "28",
    "name": "Morelganj"
  },
  {
    "id": "288",
    "districtId": "37",
    "name": "Moulvibazar Sadar"
  },
  {
    "id": "186",
    "districtId": "22",
    "name": "Mujibnagar"
  },
  {
    "id": "389",
    "districtId": "51",
    "name": "Muksudpur"
  },
  {
    "id": "465",
    "districtId": "62",
    "name": "Muktagachha"
  },
  {
    "id": "257",
    "districtId": "33",
    "name": "Muladi"
  },
  {
    "id": "370",
    "districtId": "48",
    "name": "Munshiganj Sadar"
  },
  {
    "id": "9",
    "districtId": "1",
    "name": "Muradnagar"
  },
  {
    "id": "466",
    "districtId": "62",
    "name": "Mymensingh Sadar"
  },
  {
    "id": "404",
    "districtId": "54",
    "name": "Nababganj"
  },
  {
    "id": "292",
    "districtId": "38",
    "name": "Nabiganj"
  },
  {
    "id": "30",
    "districtId": "3",
    "name": "Nabinagar"
  },
  {
    "id": "157",
    "districtId": "18",
    "name": "Nachole"
  },
  {
    "id": "394",
    "districtId": "52",
    "name": "Nagarkanda"
  },
  {
    "id": "340",
    "districtId": "44",
    "name": "Nagarpur"
  },
  {
    "id": "449",
    "districtId": "60",
    "name": "Nageshwari"
  },
  {
    "id": "99",
    "districtId": "11",
    "name": "Naikkhongchhari"
  },
  {
    "id": "460",
    "districtId": "61",
    "name": "Nakla"
  },
  {
    "id": "232",
    "districtId": "30",
    "name": "Nalchhity"
  },
  {
    "id": "149",
    "districtId": "16",
    "name": "Naldanga"
  },
  {
    "id": "458",
    "districtId": "61",
    "name": "Nalitabari"
  },
  {
    "id": "473",
    "districtId": "62",
    "name": "Nandail"
  },
  {
    "id": "128",
    "districtId": "14",
    "name": "Nandigram"
  },
  {
    "id": "10",
    "districtId": "1",
    "name": "Nangalkot"
  },
  {
    "id": "42",
    "districtId": "4",
    "name": "Naniarchar"
  },
  {
    "id": "168",
    "districtId": "19",
    "name": "Naogaon Sadar"
  },
  {
    "id": "189",
    "districtId": "23",
    "name": "Narail Sadar"
  },
  {
    "id": "330",
    "districtId": "43",
    "name": "Narayanganj Sadar"
  },
  {
    "id": "323",
    "districtId": "42",
    "name": "Naria"
  },
  {
    "id": "313",
    "districtId": "40",
    "name": "Narsingdi Sadar"
  },
  {
    "id": "26",
    "districtId": "3",
    "name": "Nasirnagar"
  },
  {
    "id": "143",
    "districtId": "16",
    "name": "Natore Sadar"
  },
  {
    "id": "368",
    "districtId": "47",
    "name": "Nawabganj"
  },
  {
    "id": "243",
    "districtId": "32",
    "name": "Nazirpur"
  },
  {
    "id": "248",
    "districtId": "32",
    "name": "Nesarabad (Swarupkathi)"
  },
  {
    "id": "491",
    "districtId": "64",
    "name": "Netrakona Sadar"
  },
  {
    "id": "164",
    "districtId": "19",
    "name": "Niamatpur"
  },
  {
    "id": "357",
    "districtId": "45",
    "name": "Nikli"
  },
  {
    "id": "427",
    "districtId": "56",
    "name": "Nilphamari Sadar"
  },
  {
    "id": "43",
    "districtId": "5",
    "name": "Noakhali Sadar"
  },
  {
    "id": "284",
    "districtId": "36",
    "name": "Osmaninagar"
  },
  {
    "id": "134",
    "districtId": "15",
    "name": "Paba"
  },
  {
    "id": "116",
    "districtId": "13",
    "name": "Pabna Sadar"
  },
  {
    "id": "206",
    "districtId": "27",
    "name": "Paikgachha"
  },
  {
    "id": "350",
    "districtId": "45",
    "name": "Pakundia"
  },
  {
    "id": "314",
    "districtId": "40",
    "name": "Palash"
  },
  {
    "id": "430",
    "districtId": "57",
    "name": "Palashbari"
  },
  {
    "id": "399",
    "districtId": "53",
    "name": "Panchagarh Sadar"
  },
  {
    "id": "153",
    "districtId": "17",
    "name": "Panchbibi"
  },
  {
    "id": "90",
    "districtId": "10",
    "name": "Panchhari"
  },
  {
    "id": "378",
    "districtId": "49",
    "name": "Pangsha"
  },
  {
    "id": "22",
    "districtId": "2",
    "name": "Parashuram"
  },
  {
    "id": "408",
    "districtId": "54",
    "name": "Parbatipur"
  },
  {
    "id": "420",
    "districtId": "55",
    "name": "Patgram"
  },
  {
    "id": "270",
    "districtId": "35",
    "name": "Patharghata"
  },
  {
    "id": "68",
    "districtId": "8",
    "name": "Patiya"
  },
  {
    "id": "162",
    "districtId": "19",
    "name": "Patnitala"
  },
  {
    "id": "235",
    "districtId": "31",
    "name": "Patuakhali Sadar"
  },
  {
    "id": "85",
    "districtId": "9",
    "name": "Pekua"
  },
  {
    "id": "451",
    "districtId": "60",
    "name": "Phulbari"
  },
  {
    "id": "207",
    "districtId": "27",
    "name": "Phultala"
  },
  {
    "id": "447",
    "districtId": "59",
    "name": "Pirgachha"
  },
  {
    "id": "436",
    "districtId": "58",
    "name": "Pirganj"
  },
  {
    "id": "445",
    "districtId": "59",
    "name": "Pirganj"
  },
  {
    "id": "242",
    "districtId": "32",
    "name": "Pirojpur Sadar"
  },
  {
    "id": "169",
    "districtId": "19",
    "name": "Porsha"
  },
  {
    "id": "490",
    "districtId": "64",
    "name": "Purbadhala"
  },
  {
    "id": "138",
    "districtId": "15",
    "name": "Puthia"
  },
  {
    "id": "62",
    "districtId": "7",
    "name": "Raipur"
  },
  {
    "id": "315",
    "districtId": "40",
    "name": "Raipura"
  },
  {
    "id": "233",
    "districtId": "30",
    "name": "Rajapur"
  },
  {
    "id": "452",
    "districtId": "60",
    "name": "Rajarhat"
  },
  {
    "id": "39",
    "districtId": "4",
    "name": "Rajasthali"
  },
  {
    "id": "376",
    "districtId": "49",
    "name": "Rajbari Sadar"
  },
  {
    "id": "456",
    "districtId": "60",
    "name": "Rajibpur"
  },
  {
    "id": "289",
    "districtId": "37",
    "name": "Rajnagar"
  },
  {
    "id": "384",
    "districtId": "50",
    "name": "Rajoir"
  },
  {
    "id": "64",
    "districtId": "7",
    "name": "Ramganj"
  },
  {
    "id": "94",
    "districtId": "10",
    "name": "Ramgarh"
  },
  {
    "id": "63",
    "districtId": "7",
    "name": "Ramgati"
  },
  {
    "id": "219",
    "districtId": "28",
    "name": "Rampal"
  },
  {
    "id": "86",
    "districtId": "9",
    "name": "Ramu"
  },
  {
    "id": "241",
    "districtId": "31",
    "name": "Rangabali"
  },
  {
    "id": "33",
    "districtId": "4",
    "name": "Rangamati Sadar"
  },
  {
    "id": "440",
    "districtId": "59",
    "name": "Rangpur Sadar"
  },
  {
    "id": "65",
    "districtId": "8",
    "name": "Rangunia"
  },
  {
    "id": "167",
    "districtId": "19",
    "name": "Raninagar"
  },
  {
    "id": "437",
    "districtId": "58",
    "name": "Ranishankail"
  },
  {
    "id": "78",
    "districtId": "8",
    "name": "Raozan"
  },
  {
    "id": "108",
    "districtId": "12",
    "name": "Rayganj"
  },
  {
    "id": "455",
    "districtId": "60",
    "name": "Roumari"
  },
  {
    "id": "100",
    "districtId": "11",
    "name": "Rowangchhari"
  },
  {
    "id": "102",
    "districtId": "11",
    "name": "Ruma"
  },
  {
    "id": "331",
    "districtId": "43",
    "name": "Rupganj"
  },
  {
    "id": "209",
    "districtId": "27",
    "name": "Rupsa"
  },
  {
    "id": "14",
    "districtId": "1",
    "name": "Sadar Dakkhin"
  },
  {
    "id": "393",
    "districtId": "52",
    "name": "Sadarpur"
  },
  {
    "id": "428",
    "districtId": "57",
    "name": "Sadullapur"
  },
  {
    "id": "431",
    "districtId": "57",
    "name": "Saghata"
  },
  {
    "id": "422",
    "districtId": "56",
    "name": "Saidpur"
  },
  {
    "id": "341",
    "districtId": "44",
    "name": "Sakhipur"
  },
  {
    "id": "398",
    "districtId": "52",
    "name": "Saltha"
  },
  {
    "id": "69",
    "districtId": "8",
    "name": "Sandwip"
  },
  {
    "id": "120",
    "districtId": "13",
    "name": "Santhia"
  },
  {
    "id": "170",
    "districtId": "19",
    "name": "Sapahar"
  },
  {
    "id": "27",
    "districtId": "3",
    "name": "Sarail"
  },
  {
    "id": "124",
    "districtId": "14",
    "name": "Sariakandi"
  },
  {
    "id": "479",
    "districtId": "63",
    "name": "Sarishabari"
  },
  {
    "id": "74",
    "districtId": "8",
    "name": "Satkania"
  },
  {
    "id": "182",
    "districtId": "21",
    "name": "Satkhira Sadar"
  },
  {
    "id": "359",
    "districtId": "46",
    "name": "Saturia"
  },
  {
    "id": "365",
    "districtId": "47",
    "name": "Savar"
  },
  {
    "id": "49",
    "districtId": "5",
    "name": "Senbag"
  },
  {
    "id": "109",
    "districtId": "12",
    "name": "Shahjadpur"
  },
  {
    "id": "54",
    "districtId": "6",
    "name": "Shahrasti"
  },
  {
    "id": "225",
    "districtId": "29",
    "name": "Shailkupa"
  },
  {
    "id": "125",
    "districtId": "14",
    "name": "Shajahanpur"
  },
  {
    "id": "202",
    "districtId": "26",
    "name": "Shalikha"
  },
  {
    "id": "309",
    "districtId": "39",
    "name": "Shalla"
  },
  {
    "id": "301",
    "districtId": "39",
    "name": "Shantiganj"
  },
  {
    "id": "218",
    "districtId": "28",
    "name": "Sharankhola"
  },
  {
    "id": "322",
    "districtId": "42",
    "name": "Shariatpur Sadar"
  },
  {
    "id": "178",
    "districtId": "20",
    "name": "Sharsha"
  },
  {
    "id": "495",
    "districtId": "38",
    "name": "Shayestaganj"
  },
  {
    "id": "132",
    "districtId": "14",
    "name": "Sherpur"
  },
  {
    "id": "457",
    "districtId": "61",
    "name": "Sherpur Sadar"
  },
  {
    "id": "362",
    "districtId": "46",
    "name": "Shibalay"
  },
  {
    "id": "382",
    "districtId": "50",
    "name": "Shibchar"
  },
  {
    "id": "133",
    "districtId": "14",
    "name": "Shibganj"
  },
  {
    "id": "159",
    "districtId": "18",
    "name": "Shibganj"
  },
  {
    "id": "316",
    "districtId": "40",
    "name": "Shibpur"
  },
  {
    "id": "183",
    "districtId": "21",
    "name": "Shyamnagar"
  },
  {
    "id": "364",
    "districtId": "46",
    "name": "Singair"
  },
  {
    "id": "144",
    "districtId": "16",
    "name": "Singra"
  },
  {
    "id": "372",
    "districtId": "48",
    "name": "Sirajdikhan"
  },
  {
    "id": "110",
    "districtId": "12",
    "name": "Sirajganj Sadar"
  },
  {
    "id": "66",
    "districtId": "8",
    "name": "Sitakunda"
  },
  {
    "id": "20",
    "districtId": "2",
    "name": "Sonagazi"
  },
  {
    "id": "51",
    "districtId": "5",
    "name": "Sonaimuri"
  },
  {
    "id": "332",
    "districtId": "43",
    "name": "Sonargaon"
  },
  {
    "id": "129",
    "districtId": "14",
    "name": "Sonatala"
  },
  {
    "id": "459",
    "districtId": "61",
    "name": "Sreebardi"
  },
  {
    "id": "290",
    "districtId": "37",
    "name": "Sreemangal"
  },
  {
    "id": "371",
    "districtId": "48",
    "name": "Sreenagar"
  },
  {
    "id": "203",
    "districtId": "26",
    "name": "Sreepur"
  },
  {
    "id": "321",
    "districtId": "41",
    "name": "Sreepur"
  },
  {
    "id": "47",
    "districtId": "5",
    "name": "Subarnachar"
  },
  {
    "id": "113",
    "districtId": "13",
    "name": "Sujanagar"
  },
  {
    "id": "300",
    "districtId": "39",
    "name": "Sunamganj Sadar"
  },
  {
    "id": "433",
    "districtId": "57",
    "name": "Sundarganj"
  },
  {
    "id": "281",
    "districtId": "36",
    "name": "Sylhet Sadar"
  },
  {
    "id": "306",
    "districtId": "39",
    "name": "Tahirpur"
  },
  {
    "id": "184",
    "districtId": "21",
    "name": "Tala"
  },
  {
    "id": "271",
    "districtId": "35",
    "name": "Taltali"
  },
  {
    "id": "342",
    "districtId": "44",
    "name": "Tangail Sadar"
  },
  {
    "id": "141",
    "districtId": "15",
    "name": "Tanore"
  },
  {
    "id": "442",
    "districtId": "59",
    "name": "Taraganj"
  },
  {
    "id": "348",
    "districtId": "45",
    "name": "Tarail"
  },
  {
    "id": "474",
    "districtId": "62",
    "name": "Tarakanda"
  },
  {
    "id": "111",
    "districtId": "12",
    "name": "Tarash"
  },
  {
    "id": "264",
    "districtId": "34",
    "name": "Tazumuddin"
  },
  {
    "id": "87",
    "districtId": "9",
    "name": "Teknaf"
  },
  {
    "id": "403",
    "districtId": "53",
    "name": "Tentulia"
  },
  {
    "id": "210",
    "districtId": "27",
    "name": "Terokhada"
  },
  {
    "id": "435",
    "districtId": "58",
    "name": "Thakurgaon Sadar"
  },
  {
    "id": "103",
    "districtId": "11",
    "name": "Thanchi"
  },
  {
    "id": "15",
    "districtId": "1",
    "name": "Titas"
  },
  {
    "id": "375",
    "districtId": "48",
    "name": "Tongibari"
  },
  {
    "id": "463",
    "districtId": "62",
    "name": "Trishal"
  },
  {
    "id": "387",
    "districtId": "51",
    "name": "Tungipara"
  },
  {
    "id": "252",
    "districtId": "33",
    "name": "Ujirpur"
  },
  {
    "id": "83",
    "districtId": "9",
    "name": "Ukhia"
  },
  {
    "id": "453",
    "districtId": "60",
    "name": "Ulipur"
  },
  {
    "id": "112",
    "districtId": "12",
    "name": "Ullapara"
  },
  {
    "id": "324",
    "districtId": "42",
    "name": "Zajira"
  },
  {
    "id": "282",
    "districtId": "36",
    "name": "Zakiganj"
  }
];

/**
 * Upazilas of one district, alphabetical — the dependent dropdown source.
 * @param {string|number|null|undefined} districtId
 * @returns {{id: string, districtId: string, name: string}[]}
 */
export function upazilasForDistrict(districtId) {
  if (districtId === null || districtId === undefined || districtId === '') return [];
  const key = String(districtId);
  return UPAZILAS.filter((u) => u.districtId === key);
}
