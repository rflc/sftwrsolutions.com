/* Shared header and footer. Edit NAV or COMPANY here and every page updates.
   Works from file:// as well as a web server. */
(() => {
  const root = new URL('../', document.currentScript.src);
  const link = (path) => new URL(path, root).href;

  const COMPANY = {
    name: 'Beyond Audio Visual',
    street: '324 Nicholas Parkway West, Suite F',
    city: 'Cape Coral, FL 33991',
    phone: '239.673.6970',
    phoneHref: 'tel:+12396736970',
    email: 'beyondav@comcast.net',
    license: 'Florida Certified Electrical Contractor License # ES12002407',
    facebook: 'https://www.facebook.com/BeyondAudioVisual/',
    instagram: 'https://www.instagram.com/beyond_audio_visual',
    sister: 'https://beyondentertainmentfl.com',
  };

  // [label, path, children]
  const NAV = [
    ['Installs', 'installs/index.html', [
      ['Country Clubs', 'installs/country-clubs.html'],
      ['Houses of Worship', 'installs/houses-of-worship.html'],
      ['Government Entities', 'installs/government.html'],
      ['Schools', 'installs/schools.html'],
      ['Sports Complexes', 'installs/sports-complexes.html'],
      ['Performance & Art Halls', 'installs/performance-art-halls.html'],
      ['Museums', 'installs/museums.html'],
      ['Restaurants', 'installs/restaurants.html'],
      ['Retail Stores', 'installs/retail-stores.html'],
      ['Medical Facilities', 'installs/medical-facilities.html'],
    ]],
    ['Service', 'service.html'],
    ['Production', 'production/index.html', [
      ['Live Events', 'production/live-events.html'],
      ['Rentals', 'production/rentals/index.html', [
        ['Audio', 'production/rentals/audio.html'],
        ['Video', 'production/rentals/video.html'],
        ['Lighting', 'production/rentals/lighting.html'],
        ['Stage & Trussing', 'production/rentals/stage-trussing.html'],
        ['Scenic Design', 'production/rentals/scenic-design.html'],
        ['Full Inventory', 'production/rentals/full-inventory.html'],
      ]],
    ]],
    ['Expertise', 'expertise/index.html', [
      ['Audio', 'expertise/audio/index.html', [
        ['Q-SYS Systems', 'expertise/audio/q-sys.html'],
        ['AHM Systems', 'expertise/audio/ahm.html'],
        ['Cloud Systems', 'expertise/audio/cloud.html'],
        ['Customizable 8 Ohm Systems', 'expertise/audio/8-ohm.html'],
        ['Customizable 70 Volt Systems', 'expertise/audio/70-volt.html'],
      ]],
      ['Video', 'expertise/video/index.html', [
        ['Blackmagic Design', 'expertise/video/blackmagic-design.html'],
        ['ZeeVee Video', 'expertise/video/zeevee.html'],
      ]],
      ['Lighting', 'expertise/lighting/index.html', [
        ['Springtree', 'expertise/lighting/springtree.html'],
        ['ADJ Lighting', 'expertise/lighting/adj.html'],
      ]],
      ['Security Cameras', 'expertise/security-cameras.html'],
      ['Data & Fiber', 'expertise/data-fiber.html'],
      ['Hearing Loop', 'expertise/hearing-loop.html'],
      ['Design', 'expertise/design.html'],
    ]],
    ['About Us', 'about/index.html', [
      ['Meet The Team', 'about/team.html'],
      ['Our Office', 'about/office.html'],
      ['Vendors', 'about/vendors.html'],
    ]],
    ['Contact Us', 'contact.html'],
  ];

  const esc = (s) => s.replace(/&/g, '&amp;');
  const here = location.href.split(/[?#]/)[0].replace(/\/$/, '/index.html');

  const item = ([label, path, children]) => {
    const href = link(path);
    const current = href === here ? ' aria-current="page"' : '';
    const sub = children
      ? `<button class="sub-toggle" type="button" aria-expanded="false" aria-label="Show ${esc(label)} submenu">▾</button>
         <ul class="submenu">${children.map(item).join('')}</ul>`
      : '';
    return `<li><a href="${href}"${current}>${esc(label)}</a>${sub}</li>`;
  };

  class SiteHeader extends HTMLElement {
    connectedCallback() {
      this.innerHTML = `
        <header class="site-header"><div class="site-header__bar">
          <a class="site-logo" href="${link('index.html')}"><img src="${link('res/beyond.svg')}" alt="${COMPANY.name}" width="1151" height="354"></a>
          <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Menu"><span class="nav-toggle__bars"></span></button>
          <nav class="site-nav" id="site-nav" aria-label="Main"><ul>${NAV.map(item).join('')}</ul></nav>
        </div></header>`;

      const nav = this.querySelector('.site-nav');
      const menuButton = this.querySelector('.nav-toggle');
      const setOpen = (li, open) => {
        li.classList.toggle('is-open', open);
        li.querySelector(':scope > .sub-toggle').setAttribute('aria-expanded', open);
      };
      const closeAll = (except) => nav.querySelectorAll('li.is-open').forEach((li) => {
        if (!except || !li.contains(except)) setOpen(li, false);
      });

      menuButton.addEventListener('click', () => {
        menuButton.setAttribute('aria-expanded', nav.classList.toggle('is-open'));
      });
      nav.addEventListener('click', (e) => {
        const button = e.target.closest('.sub-toggle');
        if (!button) return;
        const li = button.parentElement;
        const open = !li.classList.contains('is-open');
        closeAll(li);
        setOpen(li, open);
      });
      document.addEventListener('click', (e) => { if (!this.contains(e.target)) closeAll(); });
      this.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const top = e.target.closest('.site-nav > ul > li');
        closeAll();
        top?.querySelector(':scope > .sub-toggle')?.focus();
      });
    }
  }

  class SiteFooter extends HTMLElement {
    connectedCallback() {
      this.innerHTML = `
        <footer class="site-footer"><div class="site-footer__inner">
          <address>
            <strong>${COMPANY.name}</strong><br>${COMPANY.street}<br>${COMPANY.city}<br>
            <a href="${COMPANY.phoneHref}">${COMPANY.phone}</a><br>
            <a href="mailto:${COMPANY.email}">${COMPANY.email}</a>
          </address>
          <nav aria-label="Footer"><ul>
            ${NAV.map(([label, path]) => `<li><a href="${link(path)}">${esc(label)}</a></li>`).join('')}
            <li><a href="${link('legal.html')}">Accessibility / Privacy / Terms of Use</a></li>
            <li><a href="${link('sitemap.html')}">Sitemap</a></li>
          </ul></nav>
          <div>
            <ul>
              <li><a href="${COMPANY.facebook}">Facebook</a></li>
              <li><a href="${COMPANY.instagram}">Instagram</a></li>
              <li><a href="${COMPANY.sister}">Beyond Entertainment: Film and Musicals</a></li>
            </ul>
            <p>${COMPANY.license}</p>
            <p>© ${new Date().getFullYear()} ${COMPANY.name}</p>
          </div>
        </div></footer>`;
    }
  }

  customElements.define('site-header', SiteHeader);
  customElements.define('site-footer', SiteFooter);
})();
