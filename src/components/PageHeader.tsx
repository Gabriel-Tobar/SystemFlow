import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  actions?: ReactNode;
}

export function PageHeader({ title, actions }: PageHeaderProps) {
  return (
    <header className="page-head page-enter">
      <div className="page-head-copy">
        <h1>{title}</h1>
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </header>
  );
}
