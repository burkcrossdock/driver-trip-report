import type { ReactNode } from "react";

export function Shell({
  wide = false,
  title,
  subtitle,
  action,
  className,
  children,
}: {
  wide?: boolean;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const width = wide ? "shell shell-wide" : "shell";
  return (
    <>
      <header className="topbar">
        <div className={`${width} topbar-row`}>
          <div>
            <div className="wordmark">ROADRUNNER USA</div>
            <h1 className="topbar-title">{title}</h1>
            {subtitle ? <p className="topbar-sub">{subtitle}</p> : null}
          </div>
          {action}
        </div>
      </header>
      <main className={`${width} page${className ? ` ${className}` : ""}`}>{children}</main>
    </>
  );
}
