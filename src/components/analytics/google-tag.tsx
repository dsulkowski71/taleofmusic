/** Google Tag Manager container of the site. */
export const GTM_ID = "GTM-M69VTPJM";
/** Google Analytics 4 data stream (sent directly, not through Tag Manager: don't add GA4 there). */
export const GA_ID = "G-BW717BJM6C";
export const CONSENT_KEY = "tom-consent";
/** Only the live site sends data (not tests or local copies). */
export const TAG_HOST = "taleofmusic.com";

/**
 * Where the law asks for consent BEFORE statistics or advertising cookies (opt-in), told by the
 * browser's time zone: the EU/EEA, the UK, Switzerland and the rest of Europe, EU regions
 * overseas, Quebec (Law 25) and China (PIPL). An unknown time zone counts as opt-in too.
 * Elsewhere (opt-out laws such as the US states' or Brazil's) Google runs from the start,
 * a "Global Privacy Control" signal turns advertising off, and "Cookie settings" in the
 * footer lets anyone switch everything off.
 */
export const OPT_IN_ZONES =
  "^(Europe/|Arctic/|Atlantic/(Canary|Madeira|Azores|Reykjavik|Faroe|Faeroe|Jan_Mayen)|Africa/Ceuta|Asia/(Nicosia|Famagusta|Shanghai|Urumqi|Chongqing|Harbin)|America/(Toronto|Montreal|Blanc-Sablon|Guadeloupe|Martinique|Cayenne|St_Barthelemy|Marigot)|Indian/(Reunion|Mayotte))";

/**
 * Google Tag Manager and Analytics with Consent Mode v2. In opt-in regions everything that
 * stores cookies is denied until the visitor accepts in the cookie bar; elsewhere it is granted
 * unless the visitor said no (or sends Global Privacy Control, for advertising). The choice is
 * kept in this browser.
 */
export function GoogleTagHead() {
  const setup = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch(e){}
var optIn=!tz||new RegExp('${OPT_IN_ZONES}').test(tz);
var gpc=navigator.globalPrivacyControl===true;
var saved=null;try{saved=localStorage.getItem('${CONSENT_KEY}');}catch(e){}
var stats=saved?saved==='granted':!optIn;var ads=stats&&!(gpc&&saved!=='granted');
window.__tomConsent={optIn:optIn,saved:saved};
function v(b){return b?'granted':'denied';}
gtag('consent','default',{analytics_storage:v(stats),ad_storage:v(ads),ad_user_data:v(ads),ad_personalization:v(ads),wait_for_update:500});
if(location.hostname==='${TAG_HOST}'){dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});
gtag('js',new Date());gtag('config','${GA_ID}');
['gtag/js?id=${GA_ID}','gtm.js?id=${GTM_ID}'].forEach(function(p){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/'+p;document.head.appendChild(s);});}`;
  return <script dangerouslySetInnerHTML={{ __html: setup }} />;
}

/** Tag Manager for browsers without JavaScript (right after <body>). */
export function GoogleTagBody() {
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}
