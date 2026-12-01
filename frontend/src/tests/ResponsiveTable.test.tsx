import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResponsiveTable, { type ResponsiveTableColumn } from '../components/ui/ResponsiveTable';

type Row = { id: string; name: string; status: string; email: string };

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(min-width: 768px)' ? width >= 768 : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

const columns: ResponsiveTableColumn<Row>[] = [
  { key: 'name', label: 'Name', primary: true, render: (row) => row.name },
  { key: 'status', label: 'Status', render: (row) => row.status },
  { key: 'email', label: 'Email', render: (row) => <span className="break-all">{row.email}</span> },
];
const row: Row = {
  id: '1',
  name: 'Demo Learner',
  status: 'Confirmed',
  email: `${'verylong'.repeat(20)}@funda.test`,
};

describe('ResponsiveTable', () => {
  it.each(['users', 'learners', 'registrations', 'payments', 'audit log', 'learner registrations'])(
    'renders %s as a labelled mobile list at 375px',
    (label) => {
      setViewport(375);
      render(
        <ResponsiveTable
          rows={[row]}
          columns={columns}
          getRowKey={(item) => item.id}
          mobileTitle={(item) => item.name}
          mobileStatus={(item) => <span>{item.status}</span>}
          actions={() => <button type="button">Open</button>}
        />,
      );
      expect(screen.getByRole('list', { name: 'Records' })).toBeVisible();
      expect(screen.getByRole('listitem')).toBeVisible();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('Details'));
      expect(screen.getByText(row.email)).toBeVisible();
      expect(screen.getByText(row.email)).toHaveClass('break-all');
      expect(screen.getByRole('button', { name: 'Open' })).toBeVisible();
    },
  );

  it('renders a semantic table at 1280px and fires desktop row actions', () => {
    setViewport(1280);
    const onAction = vi.fn();
    render(
      <ResponsiveTable
        rows={[row]}
        columns={columns}
        getRowKey={(item) => item.id}
        actions={() => <button type="button" onClick={onAction}>Open</button>}
      />,
    );
    expect(screen.getByRole('table')).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('uses the provided empty state', () => {
    setViewport(375);
    render(
      <ResponsiveTable
        rows={[]}
        columns={[]}
        getRowKey={(item: { id: string }) => item.id}
        emptyState={<p>No records found</p>}
      />,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
  });
});
