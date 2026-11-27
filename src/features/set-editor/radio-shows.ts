/**
 * Radio shows and podcasts: a title naming one with an episode number is an episode of that show,
 * not a performer or an event. The guest (after "Guest Mix", "by", "with", "f2f"…) or else the
 * host is the performer. Source: the owner's list of shows (2026-11-27), plus a few seen on channels.
 */
export type RadioShow = { name: string; short: string; host: string };

export const RADIO_SHOWS: readonly RadioShow[] = [
  {
    "name": "The Martinez Brothers Radio",
    "short": "",
    "host": "The Martinez Brothers"
  },
  {
    "name": "Pure Trance Radio Classics",
    "short": "",
    "host": "Solarstone"
  },
  {
    "name": "Electronic Groove Podcast",
    "short": "",
    "host": "Electronic Groove"
  },
  {
    "name": "Cocoon Recordings Podcast",
    "short": "",
    "host": "Sven Väth / Cocoon"
  },
  {
    "name": "Hospital Records Podcast",
    "short": "",
    "host": "Hospital Records"
  },
  {
    "name": "The Sound of Renaissance",
    "short": "",
    "host": "Renaissance"
  },
  {
    "name": "The Sound of Awakenings",
    "short": "",
    "host": "Awakenings"
  },
  {
    "name": "Anjunadeep Explorations",
    "short": "",
    "host": "Anjunadeep"
  },
  {
    "name": "The Martin Garrix Show",
    "short": "",
    "host": "Martin Garrix"
  },
  {
    "name": "Sub Zero Project Radio",
    "short": "",
    "host": "Sub Zero Project"
  },
  {
    "name": "The Neurofunk Sessions",
    "short": "",
    "host": "Neurofunk"
  },
  {
    "name": "Future Sound of Egypt",
    "short": "FSOE",
    "host": "Aly & Fila"
  },
  {
    "name": "Anjunabeats Worldwide",
    "short": "ABW",
    "host": "Anjunabeats"
  },
  {
    "name": "Smash The House Radio",
    "short": "",
    "host": "Dimitri Vegas & Like Mike"
  },
  {
    "name": "Hardstyle.com Podcast",
    "short": "",
    "host": "Hardstyle.com"
  },
  {
    "name": "Drum&BassArena Radio",
    "short": "",
    "host": "Drum&BassArena"
  },
  {
    "name": "I AM HARDSTYLE Radio",
    "short": "",
    "host": "Brennan Heart"
  },
  {
    "name": "Global DJ Broadcast",
    "short": "GDJB",
    "host": "Markus Schulz"
  },
  {
    "name": "Corsten's Countdown",
    "short": "",
    "host": "Ferry Corsten"
  },
  {
    "name": "Drumcode Radio Live",
    "short": "DCR",
    "host": "Adam Beyer"
  },
  {
    "name": "RAM Records Podcast",
    "short": "",
    "host": "RAM Records"
  },
  {
    "name": "Solid Grooves Radio",
    "short": "",
    "host": "Solid Grooves"
  },
  {
    "name": "Anjunadeep Edition",
    "short": "",
    "host": "Anjunadeep"
  },
  {
    "name": "Diplo's Revolution",
    "short": "",
    "host": "Diplo"
  },
  {
    "name": "Transmission Radio",
    "short": "",
    "host": "Transmission"
  },
  {
    "name": "Mind Against Radio",
    "short": "",
    "host": "Mind Against"
  },
  {
    "name": "Hardstyle Sessions",
    "short": "",
    "host": "DJ Isaac"
  },
  {
    "name": "A State of Trance",
    "short": "ASOT",
    "host": "Armin van Buuren"
  },
  {
    "name": "Find Your Harmony",
    "short": "FYH",
    "host": "Andrew Rayel"
  },
  {
    "name": "Pure Trance Radio",
    "short": "PTR",
    "host": "Solarstone"
  },
  {
    "name": "The Essential Mix",
    "short": "",
    "host": "BBC Radio 1"
  },
  {
    "name": "Spinnin' Sessions",
    "short": "",
    "host": "Spinnin' Records"
  },
  {
    "name": "Transitions Radio",
    "short": "",
    "host": "John Digweed"
  },
  {
    "name": "Radio Wonderland",
    "short": "",
    "host": "Alison Wonderland"
  },
  {
    "name": "Dreamstate Radio",
    "short": "",
    "host": "Dreamstate"
  },
  {
    "name": "Glitterbox Radio",
    "short": "",
    "host": "Glitterbox"
  },
  {
    "name": "Balance Presents",
    "short": "",
    "host": "Balance Music"
  },
  {
    "name": "Afterlife Voyage",
    "short": "",
    "host": "Tale Of Us"
  },
  {
    "name": "Hardwell On Air",
    "short": "HOA",
    "host": "Hardwell"
  },
  {
    "name": "Liquicity Radio",
    "short": "",
    "host": "Liquicity"
  },
  {
    "name": "Hard With Style",
    "short": "HWS",
    "host": "Headhunterz"
  },
  {
    "name": "Bassdrive Radio",
    "short": "",
    "host": "Bassdrive"
  },
  {
    "name": "VONYC Sessions",
    "short": "VONYC",
    "host": "Paul van Dyk"
  },
  {
    "name": "Wake Your Mind",
    "short": "WYM",
    "host": "Cosmic Gate"
  },
  {
    "name": "Revealed Radio",
    "short": "",
    "host": "Hardwell / Revealed"
  },
  {
    "name": "Protocol Radio",
    "short": "",
    "host": "Nicky Romero"
  },
  {
    "name": "Purified Radio",
    "short": "",
    "host": "Nora En Pure"
  },
  {
    "name": "Toolroom Radio",
    "short": "",
    "host": "Mark Knight"
  },
  {
    "name": "Defected Radio",
    "short": "",
    "host": "Defected Records"
  },
  {
    "name": "Kryteria Radio",
    "short": "",
    "host": "Kryder"
  },
  {
    "name": "Fabric Podcast",
    "short": "",
    "host": "fabric"
  },
  {
    "name": "Music On Radio",
    "short": "",
    "host": "Marco Carola"
  },
  {
    "name": "Group Therapy",
    "short": "ABGT",
    "host": "Above & Beyond"
  },
  {
    "name": "Heldeep Radio",
    "short": "",
    "host": "Oliver Heldens"
  },
  {
    "name": "Hexagon Radio",
    "short": "",
    "host": "Don Diablo"
  },
  {
    "name": "Q-dance Radio",
    "short": "",
    "host": "Q-dance"
  },
  {
    "name": "Jacked Radio",
    "short": "",
    "host": "Afrojack"
  },
  {
    "name": "Aoki's House",
    "short": "",
    "host": "Steve Aoki"
  },
  {
    "name": "Exhale Radio",
    "short": "",
    "host": "Amelie Lens"
  },
  {
    "name": "Transitions",
    "short": "",
    "host": "John Digweed"
  },
  {
    "name": "UKF Podcast",
    "short": "",
    "host": "UKF"
  },
  {
    "name": "KNTXT Radio",
    "short": "",
    "host": "Charlotte de Witte"
  },
  {
    "name": "The Release",
    "short": "",
    "host": "Brennan Heart"
  },
  {
    "name": "Cercle Mix",
    "short": "",
    "host": "Cercle"
  },
  {
    "name": "Mixmag Lab",
    "short": "",
    "host": "Mixmag"
  },
  {
    "name": "Club Life",
    "short": "",
    "host": "Tiësto"
  },
  {
    "name": "PRISMATIC",
    "short": "",
    "host": "Tiësto"
  },
  {
    "name": "Clublife",
    "short": "",
    "host": "Tiësto"
  }
];
