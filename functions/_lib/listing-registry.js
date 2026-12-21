// Listing and portal registry (Gregg, Dec 16: the Travis pages made into a template for any project).
// Built by kit/build.py from kit/sheets. Do not edit by hand: change the sheet or the template and build again.
export const KIT_PORTALS = {
  "exit": "exit-portal",
  "uchp-ucmlp": "hamele-26-244"
};

export const KIT_NAMES = {
  "exit-portal": {
    "title": "EXIT Professional Real Estate Portal",
    "subtitle": "Company Portal · novakgs.com/client-portals/exit/ · Lexie Benson",
    "signin": "Company Portal"
  },
  "hamele-26-244": {
    "title": "UC Hunting Properties & United Country Midwest Lifestyle Properties Portal",
    "subtitle": "Company Portal · novakgs.com/client-portals/uchp-ucmlp/ · Travis Hamele",
    "signin": "Founding Partner Company Portal"
  }
};

export const KIT_LISTINGS = {
  "uchp-peaceful-waters": {
    "path": "/listings/UCHP/peaceful-waters/",
    "title": "Peaceful Waters Listing Page",
    "subtitle": "UC Hunting Properties · Listing"
  }
};

// keyed by "<brand>/<property>", the two path parts after /listings/
export const KIT_PAGES = {
  "UCHP/peaceful-waters": {
    "page": "_listings/UCHP/peaceful-waters/index.html",
    "job": "hamele-26-244",
    "videoGroups": [
      "videos",
      "videos-parcel"
    ],
    "layers": {
      "zip": "_listings/UCHP/peaceful-waters/files/26-244-gis-layers.zip",
      "v": 2,
      "geo": {
        "U": [
          77.09324146597072,
          0.0882868744442078,
          6895.897890351774
        ],
        "V": [
          0.03416727393800113,
          -56.33310716293911,
          2454.9507913543257
        ],
        "W": 3600,
        "H": 6770,
        "bb": "-89.5005,43.5060,-89.4838,43.5260",
        "big": "-89.5300,43.4950,-89.4550,43.5370"
      }
    },
    "headshot": {
      "key": "_listings/UCHP/peaceful-waters/img/agent-travis-hamele-headshot.png",
      "src": "https://midwestlifestyleauctions.com/wp-content/uploads/2017/02/Travis-Head-Shot-1.png"
    },
    "scripts": [
      "/listing-fixes/peaceful-waters-3d.js?v=3",
      "/listing-fixes/peaceful-waters-gallery.js?v=8",
      "/listing-fixes/peaceful-waters-photo-map.js?v=16",
      "/listing-fixes/peaceful-waters-thermal.js?v=2",
      "/listing-fixes/peaceful-waters-3d-pins.js?v=11",
      "/listing-fixes/peaceful-waters-inlay.js?v=8",
      "/listing-fixes/peaceful-waters-panel.js?v=14",
      "/listing-fixes/peaceful-waters-gps.js?v=4",
      "/listing-fixes/peaceful-waters-layers.js?v=15",
      "/listing-fixes/peaceful-waters-zoom.js?v=1",
      "/listing-fixes/peaceful-waters-counts.js?v=2",
      "/listing-fixes/peaceful-waters-contact.js?v=1",
      "/listing-fixes/peaceful-waters-tour.js?v=1",
      "/listing-fixes/peaceful-waters-measure.js?v=3"
    ],
    "zoom": {
      "mins": "Math.min(0.2,W/(SW*15.37),H/(SH*8.16))",
      "pad": 7.2,
      "pady": 3.6
    },
    "swaps": [
      [
        "<dt>Stand and camera sites</dt><dd>15, each with its best winds and a walk-in route that stays off open ground</dd><dt>Cover pinch points</dt><dd>12</dd>",
        ""
      ],
      [
        "data-show=\"aerial,bedding,stands,routes,pinch,deer,boundary\"",
        "data-show=\"aerial,bedding,corners,edges,deer,boundary\""
      ],
      [
        " Check stand sites on the ground before hanging a stand.</p>",
        "</p>"
      ]
    ]
  }
};
