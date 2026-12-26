import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

type Props = {
  label: string;
  page: number;
  pages: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  summary?: string;
};
export default function AdminPager({
  label,
  page,
  pages,
  onChange,
  disabled,
  summary,
}: Props) {
  if (pages <= 1) return null;
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  return (
    <nav className="admin-pager" aria-label={"Phân trang " + label}>
      <small aria-live="polite">
        {summary ? summary + " · " : ""}Trang {page} / {pages}
      </small>
      <div>
        <button
          type="button"
          aria-label="Trang đầu"
          disabled={disabled || page <= 1}
          onClick={() => onChange(1)}
        >
          <ChevronsLeft />
        </button>
        <button
          type="button"
          aria-label="Trang trước"
          disabled={disabled || page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft />
        </button>
        {Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map(
          (n) => (
            <button
              type="button"
              key={n}
              aria-current={n === page ? "page" : undefined}
              aria-label={"Trang " + n}
              disabled={disabled}
              onClick={() => onChange(n)}
            >
              {n}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label="Trang sau"
          disabled={disabled || page >= pages}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight />
        </button>
        <button
          type="button"
          aria-label="Trang cuối"
          disabled={disabled || page >= pages}
          onClick={() => onChange(pages)}
        >
          <ChevronsRight />
        </button>
      </div>
    </nav>
  );
}
