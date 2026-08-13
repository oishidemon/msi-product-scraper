const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://us-store.msi.com/Motherboards/Intel-Platform-Motherboard/INTEL-Z890/MAG-Z890-TOMAHAWK-WIFI';

async function getCategoryTree(page) {
    const items = await page.locator('ol.breadcrumb li.breadcrumb-item').all();
  
    const tree = [];
    for (const item of items) {
      const link = item.locator('a');
      const hasLink = await link.count() > 0;
      const name = (await item.textContent()).trim();
  
      if (name.toLowerCase() === 'home') continue;
      if (!hasLink) continue;                      
  
      const url = await link.getAttribute('href');
      tree.push({ name, url });
    }
    return tree;
  }

  async function getPrice(page) {
    const text = await page.locator('#prices-new').textContent();
    const price = parseFloat(text.replace(/[^0-9.]/g, ''));
    return price;
  }

  async function getAvailability(page) {
    const wrapper = page.locator('#prices-wrapper');
    const text = (await wrapper.textContent()).toLowerCase();
    if (text.includes('out of stock')) return 'out of stock';
    if (text.includes('in stock')) return 'in stock';
    if (text.includes('pre_order'))return 'pre-order';
    return null;
  }

  async function getAdditionalImages(page, image_url) {
    const slides = await page.locator('#carouselImages .swiper-slide[data-swiper-slide-index]').all();
  
    const seen = new Map();
    for (const slide of slides) {
      const index = await slide.getAttribute('data-swiper-slide-index');
      if (seen.has(index)) continue;
  
      const img = slide.locator('img');
      const popupUrl = await img.getAttribute('popup_img');
      if (popupUrl) seen.set(index, popupUrl);
    }
  
    const allUrls = [...seen.values()];

    return allUrls.filter((url) => url !== image_url);
  }

  async function getSpecs(page) {
    const rows = await page.locator('table tr').all();
    const specs = [];
  
    for (const row of rows) {
      const cells = await row.locator('th, td').all();
      if (cells.length < 2) continue;
  
      const name = (await cells[0].textContent()).trim();
      const value = (await cells[1].textContent()).trim().replace(/\s+/g, ' ');
  
      if (name && value) specs.push({ name, value });
    }
  
    return specs;
  }

  async function getRating(page) {
    const el = page.locator('#average-rating-info').first();
    if (await el.count() === 0) return { star_rating: null, review_count: null };
  
    const text = (await el.textContent()).trim();
    const match = text.match(/([\d.]+)\s*\((\d+)\)/);
  
    return {
      star_rating: match ? parseFloat(match[1]) : null,
      review_count: match ? parseInt(match[2], 10) : null,
    };
  }

  function getMpnFromSpecs(specs) {
    const entry = specs.find(s => s.name.toLowerCase().includes('manufacturer number'));
    return entry ? entry.value : null;
  }

  async function getBrand(page) {
    const logo = page.locator('img[alt*="MSI"]').first();
    if (await logo.count() === 0) return null;
  
    const alt = await logo.getAttribute('alt');
    const match = alt?.match(/^(\w+)/); 
    return match ? match[1] : null;
  }

(async () => {
    const browser = await chromium.launch({ headless: false });

    const page = await browser.newPage();

    await page.goto(URL, { waitUntil: 'domcontentloaded' });

    const item_id = await page.locator('input[name="product_id"]').inputValue();
    const title = await page.locator('h2.crop-text-2.title').innerText();;
    const brand = await getBrand(page)
    const category_tree = await getCategoryTree(page);
    const description = await page.locator('h2.title + div p').first().innerText();
    const product_category = category_tree.map(c => c.name).join(' > ');
    const price = await getPrice(page);
    const sale_price = null;
    const availability = await getAvailability(page);
    const image_url = await page.locator('#imagePopup').getAttribute('src');
    const additional_image_urls = await getAdditionalImages(page, image_url);
    const specs = await getSpecs(page);
    const { star_rating, review_count } = await getRating(page);
    const mpn = getMpnFromSpecs(specs);
    const gtin = null
    const scraped_at = new Date().toISOString();

    await browser.close();
    console.log('closed')

    const product = {
        url: URL,
        item_id,
        title,
        brand,
        product_category,
        category_tree,
        description,
        price,
        sale_price,
        availability,
        image_url,
        additional_image_urls,
        specs,
        star_rating,
        review_count,
        gtin,
        mpn,
        scraped_at,
      };

    const outputDir = path.join(__dirname, '..', 'output');
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(
  path.join(outputDir, 'product.json'),
  JSON.stringify(product, null, 2),
  'utf-8'
);
})();