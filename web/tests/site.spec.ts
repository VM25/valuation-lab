import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/* Every test stands alone: no shared state, no fixed delays. Figures are read from the export, not typed in. */

type State = 'within' | 'outside' | 'unclear'
type Limits = 'strict' | 'reference' | 'lenient'
interface Point { mix: number[]; unfunded?: string[]; tolerance: Record<Limits, { state: State }> }
interface Deal { id: string; acquirer: string; target: string; counted: boolean; price: number; paid: Record<Limits, string> }

const json = <T>(path: string) => JSON.parse(readFileSync(`public/data/${path}`, 'utf8')) as T
const { deals } = json<{ deals: Deal[] }>('deals.json')
const study = deals.filter((d) => d.counted)
const gridOf = (id: string) => json<{ prices: number[]; points: Point[][] }>(`lab/${id}/expected.json`)
const LIMITS: Limits[] = ['strict', 'reference', 'lenient']

function count(points: Point[], limits: Limits) {
  const funded = points.filter((p) => !p.unfunded)
  const of = (s: State) => funded.filter((p) => p.tolerance[limits].state === s).length
  return { funded: funded.length, met: of('within'), crossed: of('outside'), close: of('unclear') }
}

const PAGES = ['/deals', '/lab', '/findings', '/assumptions', '/nowhere', ...deals.map((d) => `/deals/${d.id}`)]
const WIDTHS = [[320, 568], [360, 740], [390, 844], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080]] as const
const BANNED = [/\bmodel(l?ed|s)?\b/i, /\bsimulat/i, /\bpercentile/i, /\bheadroom\b/i, /\b(un)?safe\b/i, /\bfair price\b/i, /\bguarantee/i, /operating margin/i, /[\u2013\u2014]/, /NaN|undefined|Infinity|\[object|\b0 of 0\b/]

function watch(page: Page) {
  const faults: string[] = []
  page.on('pageerror', (e) => faults.push(e.message))
  page.on('console', (m) => m.type() === 'error' && faults.push(m.text()))
  return faults
}
const spill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const words = (page: Page) =>
  page.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label],[title],[aria-valuetext]')].map((e) => ['aria-label', 'title', 'aria-valuetext'].map((a) => e.getAttribute(a) ?? '').join(' '))].join('\n'))

for (const path of PAGES) {
  test.describe(path, () => {
    test('fits every width, has no console errors and uses plain words', async ({ page }) => {
      const faults = watch(page)
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      for (const [width, height] of WIDTHS) {
        await page.setViewportSize({ width, height })
        await expect.poll(() => spill(page), { message: `spill at ${width}` }).toBeLessThanOrEqual(0)
      }
      const text = await words(page)
      for (const pattern of BANNED) expect(text).not.toMatch(pattern)
      expect(faults).toEqual([])
    })
  })
}

test.describe('story', () => {
  test('opens at the root without console errors or spill', async ({ page }) => {
    const faults = watch(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/')
    await expect(page.locator('h1').first()).toBeVisible()
    await expect.poll(() => spill(page)).toBeLessThanOrEqual(0)
    expect(faults).toEqual([])
  })

  const PANELS = [
    ['price', 'How was risk judged?', 'How was risk judged?'],
    ['size', 'How was MKS', 'How was MKS'],
    ['closing', 'See the closing figures', 'The closing figures'],
    ['debt', 'Five-year figures', 'The five years'],
    ['savings', 'See all five years', 'All five years'],
    ['plan', 'off mean?', 'off mean?'],
    ['outcomes', 'Inspect outcomes', 'each group of outcomes'],
    ['limits', 'See all risk tests', 'All six risk tests'],
    ['maximum', 'found?', 'found?'],
    ['price-test', 'Why', 'Why this result?'],
  ] as const
  for (const [scene, button, heading] of PANELS) {
    test(`panel from scene ${scene} answers its link`, async ({ page }) => {
      const faults = watch(page)
      await page.goto(`/?deal=mksi-newp#${scene}`)
      const link = page.getByRole('button', { name: button }).first()
      /* a scene can hold its link back until further down its own scroll */
      await expect.poll(() => link.evaluate((e) => { if (!e.closest('[inert]')) return true; window.scrollBy(0, 160); return false }), { timeout: 20000, intervals: [120] }).toBe(true)
      await link.click()
      const panel = page.getByRole('dialog')
      await expect(panel.getByRole('heading', { level: 2 })).toContainText(heading)
      await expect(panel.getByText('In preparation')).toHaveCount(0)
      const text = await panel.innerText()
      for (const pattern of BANNED) expect(text).not.toMatch(pattern)
      expect(faults).toEqual([])
    })
  }
})

test.describe('links', () => {
  test('every internal link on the supporting pages leads to a page', async ({ page }) => {
    const seen = new Set<string>()
    for (const path of ['/deals', '/findings', '/assumptions', '/lab', '/deals/mksi-newp']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      for (const href of await page.locator('a[href^="/"]').evaluateAll((a) => a.map((e) => e.getAttribute('href')!))) seen.add(href.split(/[?#]/)[0]!)
    }
    for (const href of seen) expect(PAGES.concat('/'), href).toContain(href)
  })

  test('the deals list keeps the other cases apart and sorts', async ({ page }) => {
    await page.goto('/deals')
    const nine = page.getByRole('list', { name: 'Nine study deals' })
    await expect(nine.locator(':scope > li')).toHaveCount(study.length)
    await expect(page.getByRole('list', { name: 'Three other cases' }).locator(':scope > li')).toHaveCount(deals.length - study.length)
    for (const d of deals.filter((x) => !x.counted)) await expect(page.locator(`a[href="/?deal=${d.id}"]`)).toHaveCount(0)
    await page.getByRole('radio', { name: 'Price' }).click({ force: true })
    await expect(page.getByRole('radio', { name: 'Price' })).toBeChecked()
    const dearest = study.toSorted((a, b) => b.price - a.price)
    const first = await nine.locator(':scope > li').first().innerText()
    expect([dearest[0]!.target, dearest.at(-1)!.target].some((t) => first.includes(t))).toBe(true)
  })

  for (const d of study) {
    test(`${d.id} links back to its story and has a filing`, async ({ page }) => {
      await page.goto(`/deals/${d.id}`)
      await expect(page.locator('h1')).toContainText(d.target)
      await expect(page.locator(`a[href^="/?deal=${d.id}#"]`).first()).toBeVisible()
      await expect(page.locator('a[href*="sec.gov"]').first()).toHaveAttribute('href', /^https:/)
      if (d.paid.reference === 'undetermined') await expect(page.locator('.vd-cut')).not.toContainText('estimate of about')
    })
  }
})

test.describe('data', () => {
  test('6,534 stored points carry a status under all three sets of limits', () => {
    let points = 0
    for (const d of study) {
      const g = gridOf(d.id)
      expect(g.prices).toHaveLength(11)
      for (const row of g.points) {
        expect(row).toHaveLength(66)
        for (const p of row) {
          points++
          if (!p.unfunded) for (const t of LIMITS) expect(['within', 'outside', 'unclear']).toContain(p.tolerance[t].state)
        }
      }
    }
    expect(points).toBe(6534)
  })

  for (const d of study) {
    test(`${d.id}: lab counts at the price paid match the export for each set of limits`, async ({ page }) => {
      const row = gridOf(d.id).points[5]!
      for (const t of LIMITS) {
        await page.goto(`/lab?deal=${d.id}&limits=${t}`)
        const c = count(row, t)
        const expected = c.funded === 0 ? /none of the 66|could be funded/ : new RegExp(`${c.funded} of the 66 ways could be funded, ${c.met} met every limit, ${c.crossed} crossed one and ${c.close} were too close`)
        await expect(page.getByText(expected).first()).toBeVisible()
      }
    })
  }

  for (const [price, level, funded, met] of [['1', 5, 55, 0], ['0.9', 4, 60, 0], ['0.8', 3, 63, 50]] as const) {
    test(`Newport at ${price} times the price paid`, async ({ page }) => {
      expect(count(gridOf('mksi-newp').points[level]!, 'reference')).toMatchObject({ funded, met })
      await page.goto(`/lab?deal=mksi-newp&price=${price}`)
      await expect(page.getByText(`${funded} of the 66 ways could be funded, ${met} met every limit`)).toBeVisible()
      await expect(page.getByRole('radiogroup', { name: /66/ }).or(page.locator('.vd-cells [role="radiogroup"]')).first()).toBeVisible()
    })
  }

  test('later results show 43 of 64 full-year readings inside', async ({ page }) => {
    await page.goto('/findings')
    await expect(page.locator('main')).toContainText(/43 of (the )?64/)
  })

  test('the all-share case states its result without a maximum shortcut', async ({ page }) => {
    await page.goto('/deals/nano-rtec')
    await expect(page.locator('.vd-answer')).toContainText('About $759 million')
  })

  for (const d of deals.filter((x) => x.paid.reference === 'undetermined')) {
    test(`${d.id}: an unsettled case gets no verdict`, async ({ page }) => {
      await page.goto(`/deals/${d.id}`)
      await expect(page.locator('.vd-answer')).toContainText('does not settle')
      await expect(page.locator('.vd-answer')).not.toContainText('About $')
    })
  }
})

test.describe('lab', () => {
  const LINK = '/lab?deal=mksi-newp&conditions=expected&limits=reference&price=0.8&mix=30-30-40'

  test('a copied link is restored on refresh and Back returns to it', async ({ page }) => {
    await page.goto(LINK)
    const chosen = async () => {
      await expect(page.getByLabel('Deal')).toHaveValue('mksi-newp')
      await expect(page.getByRole('slider')).toHaveValue('3')
      await expect(page.getByRole('radio', { name: 'Reference' })).toBeChecked()
      await expect(page.getByRole('alert')).toHaveCount(0)
    }
    await chosen()
    await page.reload()
    await chosen()
    await page.getByRole('button', { name: 'Price paid' }).click()
    await expect(page).toHaveURL(/price=1(&|$)/)
    await page.goBack()
    await chosen()
  })

  for (const [query, note] of [
    ['deal=nothing', 'No deal is recorded'],
    ['price=0.85', 'is not stored'],
    ['mix=35-35-30', 'is not one of the 66 ways'],
    ['limits=loose', 'is not one of the three sets'],
    ['conditions=boom', 'is not one of the conditions'],
    ['deal=tmo-feic&conditions=share-price', 'Market share prices are not available'],
  ] as const) {
    test(`explains a link with ${query}`, async ({ page }) => {
      await page.goto(`/lab?${query}`)
      await expect(page.getByRole('alert')).toContainText(note)
    })
  }

  test('says when no maximum exists for the chosen conditions', async ({ page }) => {
    await page.goto('/lab?deal=mksi-newp&conditions=double-cost')
    await expect(page.getByText(/No estimated maximum is available/)).toBeVisible()
  })

  test('choices by keyboard change the address and the figures', async ({ page }) => {
    await page.goto(LINK)
    await page.getByRole('slider').focus()
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/price=0\.9/)
    await page.getByRole('radio', { name: 'Lenient' }).click({ force: true })
    await expect(page).toHaveURL(/limits=lenient/)
    await page.getByLabel('Deal').selectOption('ceco-mpr')
    await expect(page.locator('.vd-answer')).toContainText('Met-Pro')
    await expect(page).toHaveURL(/price=1&/)
  })
})

test.describe('lab statuses', () => {
  const WORDS = { within: 'met every limit', outside: 'crossed a limit', unclear: 'too close to call' }
  for (const d of study) {
    test(`${d.id}: all 66 ways shown match the export at 11 prices under three sets of limits`, async ({ page }) => {
      const g = gridOf(d.id)
      await page.goto(`/lab?deal=${d.id}`)
      let checked = 0
      for (const t of LIMITS) {
        const choice = page.getByRole('radio', { name: t[0]!.toUpperCase() + t.slice(1) })
        await choice.click({ force: true })
        await expect(choice).toBeChecked()
        for (const [level, points] of g.points.entries()) {
          await page.getByRole('slider').fill(String(level))
          await expect(page.locator('.vd-cells')).toHaveAttribute('data-at', `${d.id}|${level}|${t}`)
          const shown = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll<SVGGElement>('.vd-cells [role="radio"]')].map((e) => [e.dataset.mix!, e.getAttribute('aria-label')!.split(': ')[1]!.split(',')[0]!])))
          const stored = Object.fromEntries(points.map((p) => [p.mix.map(Math.round).join('-'), p.unfunded ? 'could not be funded' : WORDS[p.tolerance[t].state]]))
          expect(shown, `${t} at step ${level}`).toEqual(stored)
          checked += Object.keys(shown).length
        }
      }
      expect(checked).toBe(3 * 11 * 66)
    })
  }
})

test.describe('named cases', () => {
  const between = 'Five displayed ways could fund the purchase. None met every limit. A finer search found one between the displayed 10% steps.'

  test('Met-Pro: a mix between the displayed steps passes at about $213m', async ({ page }) => {
    const row = gridOf('ceco-mpr').points[5]!
    expect(count(row, 'reference')).toMatchObject({ funded: 5, met: 0 })
    await page.goto('/lab?deal=ceco-mpr')
    await expect(page.locator('.vd-lab-read')).toContainText(between)
    await expect(page.locator('main')).toContainText('about $213m')
    await page.goto('/deals/ceco-mpr')
    await expect(page.locator('.vd-answer')).toContainText(between)
    await expect(page.locator('.vd-answer')).toContainText('About $213 million')
  })

  test('Ixia: 20% lower still gives no passing way, above the maximum, on an estimated share price', async ({ page }) => {
    expect(count(gridOf('keys-xxia').points[3]!, 'reference').met).toBe(0)
    await page.goto('/lab?deal=keys-xxia&price=0.8')
    const read = page.locator('.vd-lab-read')
    await expect(read).toContainText(' 0 met every limit')
    await expect(read).toContainText('above the estimated maximum of about $1,316m')
    await expect(read).toContainText('Keysight\u2019s share price was estimated')
    await expect(page.locator('main')).toContainText('priced from a filed average or range')
  })

  test('says so when a new deal has no market prices', async ({ page }) => {
    await page.goto('/lab?deal=mksi-newp&conditions=share-price')
    await expect(page.getByLabel('Conditions')).toHaveValue('share-price')
    await page.getByLabel('Deal').selectOption('tmo-feic')
    await expect(page.getByRole('alert')).toContainText(/Market share prices are not available for Thermo Fisher.* and FEI/)
    await expect(page.getByLabel('Conditions')).toHaveValue('expected')
    await page.getByRole('radio', { name: 'Lenient' }).click({ force: true })
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})

test.describe('layout', () => {
  const onScreen = (page: Page, selector: string) => page.locator(selector).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight })

  for (const [width, height] of [[1280, 720], [1440, 900]] as const) {
    test(`lab at ${width}x${height} shows price, slider, whole triangle and key at once`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto('/lab')
      await expect(page.locator('.vd-cells svg')).toBeVisible()
      for (const part of ['.vd-lab-price', '.vd-cells svg', '.vd-lab-read .vd-key']) await expect.poll(() => onScreen(page, part), { message: part }).toBe(true)
    })
  }

  test('lab on a phone: moving the slider changes hexagons on the same screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/lab')
    await expect(page.locator('.vd-cells svg')).toBeVisible()
    await expect.poll(() => onScreen(page, '.vd-lab-price')).toBe(true)
    await expect.poll(() => onScreen(page, '.vd-cells svg')).toBe(false)
    const visible = () => page.evaluate(() => [...document.querySelectorAll('.vd-cells [role="radio"]')].filter((e) => e.getBoundingClientRect().bottom <= innerHeight).map((e) => e.getAttribute('aria-label')!.split(': ')[1]!.split(',')[0]).join())
    const before = await visible()
    await page.getByRole('slider').fill('3')
    await expect.poll(visible).not.toBe(before)
    await page.locator('.vd-lab-price').evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 60))
    for (const part of ['.vd-lab-price', '.vd-cells svg', '.vd-lab-read']) await expect.poll(() => onScreen(page, part), { message: part }).toBe(true)
  })

  for (const [path, most] of [['/findings', 9000], ['/assumptions', 6000], ['/deals/mksi-newp', 9000]] as const) {
    test(`${path} on a phone is short, with long tables closed and reachable by keyboard`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(most)
      const folds = page.locator('details.vd-fold')
      await expect(page.locator('details.vd-fold[open]')).toHaveCount(0)
      for (const fold of await folds.all()) {
        await fold.locator(':scope > summary').focus()
        await page.keyboard.press('Enter')
        await expect(fold).toHaveAttribute('open', '')
      }
      await page.setViewportSize({ width: 320, height: 568 })
      await expect.poll(() => spill(page)).toBeLessThanOrEqual(0)
    })
  }

  test('lab renders and responds with reduced motion', async ({ page }) => {
    const faults = watch(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/lab')
    await expect(page.locator('.vd-cells [role="radio"]')).toHaveCount(66)
    const moving = await page.evaluate(() => [...document.querySelectorAll('.vd main *')].filter((e) => getComputedStyle(e).transitionDuration.split(',').some((d) => parseFloat(d) > 0) || getComputedStyle(e).animationName !== 'none').length)
    expect(moving).toBe(0)
    await page.getByRole('slider').fill('3')
    await expect(page.locator('.vd-lab-read')).toContainText('50 met every limit')
    expect(faults).toEqual([])
  })
})
