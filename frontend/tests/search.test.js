import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'

const origin = 'https://bbcc.test'
const endpoint = '/api/v1/articles/search'

function results(title) {
  return { articles: [{ id: 1, title, authors: [], keywords: [], magazine_id: 1 }], total: 1 }
}

for (const status of [200, 500]) {
  test(`resposta atrasada (${status}) não substitui a busca mais recente`, async (t) => {
    const browser = await chromium.launch({ channel: 'chrome' })
    t.after(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)

    let release
    const pending = new Promise((resolve) => { release = resolve })
    await page.route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === endpoint) {
        if (request.postDataJSON().query === 'antiga') {
          await pending
          return route.fulfill({ status, json: results('Artigo anterior') })
        }
        return route.fulfill({ json: results('Artigo atual') })
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] })
      const file = url.pathname === '/artigos' ? '/index.html' : url.pathname
      return route.fulfill({ path: 'dist' + file })
    })

    const first = page.waitForRequest(origin + endpoint)
    await page.goto(origin + '/artigos?q=antiga')
    const request = await first
    const input = page.getByRole('searchbox', { name: 'Buscar publicações' })
    await input.fill('recente')
    await input.press('Enter')
    const titles = page.locator('section[aria-label="Resultados"] h2')
    await titles.getByText('Artigo atual').waitFor()

    release()
    const response = await request.response()
    if (response) await response.finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(await titles.allTextContents(), ['Artigo atual'])
  })
}
