import {
  Button,
  Card,
  Drawer,
  FieldError,
  Input,
  Label,
  TextArea,
  TextField,
  buttonVariants,
  toast,
  useOverlayState,
} from '@heroui/react'

import { notify, notifyApiError } from '../app/notify'

import { DateTile, EmptyState, Icon, PageHeader, SkeletonRows, StatusPill, UserAvatar, icons } from '.'

// Development gallery: every shared component in both themes, side by side.
// Each panel redeclares the theme attribute and class, so it renders independently of <html>.

const PEOPLE = [
  { id: 1, name: 'Mei Chan' },
  { id: 2, name: 'Kevin Lau' },
  { id: 3, name: 'Alex Wong' },
  { id: 4, name: 'Priya Nair' },
  { id: 5, name: 'Sam Ho' },
  { id: 6, name: 'Daniel Fung' },
]

const SWATCHES = [
  ['--accent', 'accent'],
  ['--success', 'success'],
  ['--warning', 'warning'],
  ['--danger', 'danger'],
  ['--attention', 'attention'],
  ['--surface', 'surface'],
  ['--default', 'default'],
  ['--off', 'off'],
]

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="lf-caption m-0">{title}</h2>
      {children}
    </section>
  )
}

// Toasts and drawers render in a portal under <html>, so they follow the page theme, not the panel.
function Overlays() {
  const drawer = useOverlayState()
  return (
    <Section title="Toasts and drawer (follow the page theme)">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onPress={() => notify('Saved your changes')}>
          Info toast
        </Button>
        <Button size="sm" variant="secondary" onPress={() => toast.success('Request submitted')}>
          Success toast
        </Button>
        <Button size="sm" variant="secondary" onPress={() => notifyApiError(new Error('demo'))}>
          Error toast
        </Button>
        <Drawer state={drawer}>
          <Drawer.Trigger className={buttonVariants({ size: 'sm', variant: 'secondary' })}>
            Open drawer
          </Drawer.Trigger>
          <Drawer.Backdrop>
            <Drawer.Content placement="left">
              <Drawer.Dialog aria-label="Demo drawer">
                <Drawer.Header>
                  <Drawer.Heading>Navigation drawer</Drawer.Heading>
                </Drawer.Header>
                <Drawer.Body>Esc, the Close button or a click outside closes it.</Drawer.Body>
                <Drawer.Footer>
                  <Button size="sm" variant="secondary" onPress={drawer.close}>
                    Close
                  </Button>
                </Drawer.Footer>
              </Drawer.Dialog>
            </Drawer.Content>
          </Drawer.Backdrop>
        </Drawer>
      </div>
    </Section>
  )
}

function Panel({ theme }) {
  return (
    <div
      data-theme={theme}
      className={`${theme} flex min-w-0 flex-1 basis-[min(100%,460px)] flex-col gap-8 rounded-card bg-background p-4 text-foreground sm:p-6`}
      style={{ boxShadow: 'var(--shadow)' }}
    >
      <PageHeader
        title="My leave"
        description="Next leave starts in 12 days."
        actions={
          <Button variant="primary">
            <Icon name="plus" /> New request
          </Button>
        }
      />

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Submit</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger-soft">Reject</Button>
          <Button variant="primary" isDisabled>
            Disabled
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary">
            Edit
          </Button>
          <Button size="sm" variant="ghost">
            Open approvals
          </Button>
          <Button size="sm" variant="ghost" isIconOnly aria-label="Close">
            <Icon name="close" />
          </Button>
          <Button size="sm" variant="ghost" isIconOnly aria-label="Switch theme">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </Button>
        </div>
      </Section>

      <Section title="Fields">
        <TextField className="max-w-72" name={`email-${theme}`}>
          <Label>Email</Label>
          <Input placeholder="name@worksmartse.com" />
        </TextField>
        <TextField className="max-w-72" name={`bad-${theme}`} defaultValue="S03" isInvalid>
          <Label>Staff ID</Label>
          <Input />
          <FieldError>Staff ID is already in use.</FieldError>
        </TextField>
        <TextField className="max-w-72" name={`reason-${theme}`}>
          <Label>Reason</Label>
          <TextArea rows={2} placeholder="Add context for your Approver" />
        </TextField>
      </Section>

      <Section title="Status pills">
        <div className="flex flex-wrap items-center gap-2">
          {['PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'CANCELLED'].map(status => (
            <StatusPill key={status} status={status} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'CANCELLED'].map(status => (
            <StatusPill key={status} status={status} size="lg" />
          ))}
        </div>
      </Section>

      <Section title="Avatars and date tiles">
        <div className="flex items-center gap-2">
          {PEOPLE.map(person => (
            <UserAvatar key={person.id} {...person} />
          ))}
        </div>
        <div className="flex items-center gap-3">
          {[20, 22, 24, 32].map(size => (
            <UserAvatar key={size} id={size} name="Mei Chan" size={size} />
          ))}
          <span className="ml-4" />
          <DateTile date="2026-11-16" soon />
          <DateTile date="2026-12-01" />
          <DateTile date="2027-01-09" />
        </div>
      </Section>

      <Section title="Card with rows, loading and empty">
        <Card className="gap-0 p-0">
          <Card.Header className="flex-row items-center justify-between px-[18px] pt-4 pb-3">
            <Card.Title>Coming up</Card.Title>
            <Button size="sm" variant="ghost">
              All requests
            </Button>
          </Card.Header>
          <Card.Content className="gap-0">
            {[
              ['2026-11-16', 'Annual · 16–20 Nov · 5 days', 'PENDING', true],
              ['2026-12-23', 'Annual · 23–31 Dec · 7 days', 'APPROVED', false],
              ['2026-09-02', 'Sick · 2–3 Sep · 2 days', 'CANCELLED', false],
            ].map(([date, line, status, soon]) => (
              <div
                key={date}
                className="flex items-center gap-4 border-t border-line px-[18px] py-3"
              >
                <DateTile date={date} soon={soon} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{line}</div>
                  <div className="text-xs text-muted">submitted 28 Oct</div>
                </div>
                <StatusPill status={status} />
              </div>
            ))}
          </Card.Content>
        </Card>
        <Card className="gap-0 p-0">
          <SkeletonRows rows={3} />
        </Card>
        <Card className="gap-0 p-0">
          <EmptyState
            icon={icons.checkDouble}
            tone="ok"
            title="Nothing to review."
            description="New requests from staff appear here."
          />
        </Card>
        <Card className="gap-0 p-0">
          <EmptyState
            icon={icons.records}
            title="Nothing booked."
            action={
              <Button size="sm" variant="secondary">
                Plan time off
              </Button>
            }
          />
        </Card>
      </Section>

      <Overlays />

      <Section title="Palette">
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map(([variable, label]) => (
            <div key={label} className="flex flex-col items-start gap-1 text-xs text-muted">
              <span
                className="h-8 w-14 rounded-btn"
                style={{ background: `var(${variable})`, boxShadow: 'var(--shadow)' }}
              />
              {label}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Icons">
        <div className="flex flex-wrap gap-3 text-muted">
          {Object.keys(icons).map(name => (
            <span key={name} title={name} className="inline-flex">
              <Icon name={name} size={20} />
            </span>
          ))}
        </div>
      </Section>
    </div>
  )
}

export default function ComponentsPreview() {
  return (
    <main className="flex flex-wrap gap-4 bg-sunken p-3 sm:gap-6 sm:p-6">
      <Panel theme="light" />
      <Panel theme="dark" />
    </main>
  )
}
