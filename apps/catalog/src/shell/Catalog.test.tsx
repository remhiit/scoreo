import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Catalog } from './Catalog'

const html = document.documentElement

function openAt(url: string) {
  window.history.replaceState(null, '', url)
  render(<Catalog />)
}

describe('Catalog theme', () => {
  beforeEach(() => {
    localStorage.clear()
    html.removeAttribute('data-theme')
    html.removeAttribute('data-accent')
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('opens on the flavor and accent the URL pins, over the remembered theme', () => {
    localStorage.setItem('scoreo-catalog-theme', JSON.stringify({ flavor: 'mocha', accent: 'red' }))
    openAt('/?flavor=latte&accent=mauve#atoms')
    expect(html).toHaveAttribute('data-theme', 'latte')
    expect(html).toHaveAttribute('data-accent', 'mauve')
  })

  it('pins the flavor alone and keeps the remembered accent', () => {
    localStorage.setItem(
      'scoreo-catalog-theme',
      JSON.stringify({ flavor: 'latte', accent: 'teal' }),
    )
    openAt('/?flavor=mocha')
    expect(html).toHaveAttribute('data-theme', 'mocha')
    expect(html).toHaveAttribute('data-accent', 'teal')
  })

  it('ignores a value no Catppuccin sheet knows and falls back to the remembered theme', () => {
    localStorage.setItem(
      'scoreo-catalog-theme',
      JSON.stringify({ flavor: 'frappe', accent: 'blue' }),
    )
    openAt('/?flavor=solarized&accent=plaid')
    expect(html).toHaveAttribute('data-theme', 'frappe')
    expect(html).toHaveAttribute('data-accent', 'blue')
  })
})
