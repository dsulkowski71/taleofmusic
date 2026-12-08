/** Google Tag Manager container of the site. */
export const GTM_ID = "GTM-M69VTPJM";
/** Google Analytics 4 data stream (sent directly, not through Tag Manager: don't add GA4 there). */
export const GA_ID = "G-BW717BJM6C";
export const CONSENT_KEY = "tom-consent";
/** Only the live site sends data (not tests or local copies). */
export const TAG_HOST = "taleofmusic.com";

/**
 * Google Tag Manager with Consent Mode v2: everything that stores cookies is denied until the
 * visitor accepts in the cookie bar (the choice is kept in this browser). Until then Google
 * gets only cookieless pings.
 */
export function GoogleTagHead() {
  const setup = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});
try{if(localStorage.getItem('${CONSENT_KEY}')==='granted'){gtag('consent','update',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});}}catch(e){}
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
