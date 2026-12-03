import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppHeader } from './AppHeader'
import { Banner } from './Banner'
import { Dialog } from './Dialog'
import { DropZone } from './DropZone'
import { ModuleGameActions } from './ModuleGameActions'
import { Sheet, SheetRow } from './Sheet'
import { SideMenu } from './SideMenu'
import { ThemePicker } from './ThemePicker'

describe('AppHeader', () => {
  it('renders back, title and menu', () => {
    const onBack = vi.fn()
    const onMenu = vi.fn()
    render(
      <AppHeader
        title="Skyjo"
        back={{ label: 'Back', onClick: onBack }}
        menu={{ label: 'Menu', onClick: onMenu }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Skyjo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(onBack).toHaveBeenCalledOnce()
    expect(onMenu).toHaveBeenCalledOnce()
  })
})

describe('Dialog', () => {
  it('renders nothing when closed', () => {
    render(
      <Dialog open={false} title="Delete match?">
        body
      </Dialog>,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is named by its title and closes on Escape and scrim click', () => {
    const onClose = vi.fn()
    render(
      <Dialog open title="Delete match?" onClose={onClose} actions={<button>Delete</button>}>
        This match will be lost.
      </Dialog>,
    )
    expect(screen.getByRole('dialog', { name: 'Delete match?' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('dialog').parentElement!)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('does not close when clicking inside', () => {
    const onClose = vi.fn()
    render(
      <Dialog open title="T" onClose={onClose}>
        inside
      </Dialog>,
    )
    fireEvent.click(screen.getByText('inside'))
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('Sheet', () => {
  it('renders its rows and actions and closes on Escape', () => {
    const onClose = vi.fn()
    render(
      <Sheet open title="Round 4" onClose={onClose} actions={<button>Save round</button>}>
        <SheetRow name="Léa" meta={16}>
          <input aria-label="Léa" />
        </SheetRow>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Round 4' })).toBeInTheDocument()
    expect(screen.getByText(/· 16/)).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('SideMenu', () => {
  it('lists its items and closes', () => {
    const onClose = vi.fn()
    const onStats = vi.fn()
    render(
      <SideMenu
        open
        closeLabel="Close"
        onClose={onClose}
        items={[{ icon: 'stats', label: 'Stats', onClick: onStats }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Stats' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onStats).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('Banner', () => {
  it('renders steps and a single action', () => {
    const onResume = vi.fn()
    render(
      <Banner
        title="Getting started"
        steps={['Add players', 'Create a game type']}
        action={{ label: 'Resume', icon: 'play', onClick: onResume }}
      />,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(onResume).toHaveBeenCalledOnce()
  })

  it('labels a hint, not a section: its title is no heading', () => {
    render(<Banner title="Getting started" steps={['Add players']} />)
    expect(screen.getByText('Getting started')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('renders children between the steps and the action, which keeps its label', () => {
    render(
      <Banner
        title="Tarot match in progress"
        steps={['Round 4']}
        action={{ label: 'Resume match', icon: 'play', onClick: () => {} }}
      >
        <span>Started 20 minutes ago</span>
      </Banner>,
    )
    const child = screen.getByText('Started 20 minutes ago')
    const step = screen.getByRole('listitem')
    const action = screen.getByRole('button', { name: 'Resume match' })
    expect(step.compareDocumentPosition(child) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(child.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('DropZone', () => {
  it('hands the chosen file back', () => {
    const onFile = vi.fn()
    render(<DropZone label="Choose a JSON file" accept=".json" onFile={onFile} />)
    const file = new File(['{}'], 'scores.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('Choose a JSON file'), { target: { files: [file] } })
    expect(onFile).toHaveBeenCalledWith(file)
  })
})

describe('ThemePicker', () => {
  it('reports flavor and accent choices', () => {
    const onFlavor = vi.fn()
    const onAccent = vi.fn()
    render(
      <ThemePicker
        flavorLabel="Flavor"
        accentLabel="Accent"
        flavors={[
          { value: 'latte', label: 'Latte' },
          { value: 'mocha', label: 'Mocha' },
        ]}
        flavor="latte"
        onFlavorChange={onFlavor}
        accents={[
          { value: 'mauve', label: 'Mauve' },
          { value: 'blue', label: 'Blue' },
        ]}
        accent="mauve"
        onAccentChange={onAccent}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Mocha' }))
    fireEvent.click(screen.getByRole('button', { name: 'Blue' }))
    expect(onFlavor).toHaveBeenCalledWith('mocha')
    expect(onAccent).toHaveBeenCalledWith('blue')
  })
})

describe('Panel', () => {
  it('is a region named by its title', async () => {
    const { Panel } = await import('./Panel')
    render(
      <Panel title="The Invincible" description="Longest win streak">
        <span>Alice</span>
      </Panel>,
    )
    expect(screen.getByRole('region', { name: 'The Invincible' })).toHaveTextContent('Alice')
  })
})

describe('ModuleGameActions', () => {
  const labels = { undo: 'Undo', abandon: 'Abandon', save: 'Save', end: 'End' }
  const handlers = () => ({ onUndo: vi.fn(), onAbandon: vi.fn() })

  it('offers undo and abandon while playing, never save', () => {
    const h = handlers()
    const { container } = render(<ModuleGameActions phase="playing" labels={labels} {...h} />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abandon' }))
    expect(h.onUndo).toHaveBeenCalledOnce()
    expect(h.onAbandon).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End' })).not.toBeInTheDocument()
    expect(container.querySelector('.sc-action-bar')).toBeNull()
    expect(screen.getByRole('button', { name: 'Abandon' })).toHaveClass('sc-btn--danger')
  })

  it('disables undo when there is nothing to undo', () => {
    render(<ModuleGameActions phase="playing" labels={labels} undoDisabled {...handlers()} />)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('adds the end action only when the game is ended by hand', () => {
    const onEnd = vi.fn()
    render(<ModuleGameActions phase="playing" labels={labels} onEnd={onEnd} {...handlers()} />)
    fireEvent.click(screen.getByRole('button', { name: 'End' }))
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('pins the module primary and undo in the bottom bar, end and abandon quiet in place', () => {
    const h = handlers()
    const onEnd = vi.fn()
    const onClick = vi.fn()
    const { container } = render(
      <ModuleGameActions
        phase="playing"
        labels={labels}
        onEnd={onEnd}
        primary={{ label: 'Record · 1 400', onClick }}
        {...h}
      />,
    )
    const bar = container.querySelector('.sc-action-bar')
    expect(bar).not.toBeNull()
    const record = screen.getByRole('button', { name: 'Record · 1 400' })
    expect(bar).toContainElement(record)
    expect(record).toHaveClass('sc-btn--fill')
    expect(bar).toContainElement(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.click(record)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.click(screen.getByRole('button', { name: 'End' }))
    fireEvent.click(screen.getByRole('button', { name: 'Abandon' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(h.onUndo).toHaveBeenCalledOnce()
    expect(onEnd).toHaveBeenCalledOnce()
    expect(h.onAbandon).toHaveBeenCalledOnce()
    expect(bar).not.toContainElement(screen.getByRole('button', { name: 'Abandon' }))
    expect(screen.getByRole('button', { name: 'Abandon' })).toHaveClass('sc-btn--ghost')
  })

  it('disables the primary when the module says so', () => {
    render(
      <ModuleGameActions
        phase="playing"
        labels={labels}
        primary={{ label: 'Record', onClick: vi.fn(), disabled: true }}
        {...handlers()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Record' })).toBeDisabled()
  })

  it('pins save full width in the bottom bar once finished, undo and extras under it', () => {
    const h = { onUndo: vi.fn(), onSave: vi.fn() }
    const { container } = render(
      <ModuleGameActions phase="finished" labels={labels} {...h}>
        <button type="button">Resume</button>
      </ModuleGameActions>,
    )
    const bar = container.querySelector('.sc-action-bar')
    expect(bar).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(h.onSave).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('sc-btn--full')
    expect(bar).toContainElement(screen.getByRole('button', { name: 'Undo' }))
    expect(bar).toContainElement(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.queryByRole('button', { name: 'Abandon' })).not.toBeInTheDocument()
  })
})
