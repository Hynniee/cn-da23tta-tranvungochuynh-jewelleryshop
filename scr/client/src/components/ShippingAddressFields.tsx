import { normalizeSearch } from "../lib/commerce";
import { useEffect, useId, useState } from "react";
import { request } from "../lib/api";

type Location = { code: string; name: string };
export type ShippingAddressValue = {
  provinceCode: string;
  wardCode: string;
  addressLine: string;
};
export default function ShippingAddressFields({
  value,
  onChange,
}: {
  value: ShippingAddressValue;
  onChange: (value: ShippingAddressValue) => void;
}) {
  const [provinces, setProvinces] = useState<Location[]>([]);
  const [wards, setWards] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingWards, setLoadingWards] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request("/locations/provinces", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setProvinces(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Không tải được danh mục tỉnh/thành. Vui lòng thử lại");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    setWards([]);
    setLoadingWards(false);
    if (!value.provinceCode) return;
    const controller = new AbortController();
    setLoadingWards(true);
    setError("");
    request(
      `/locations/provinces/${encodeURIComponent(value.provinceCode)}/wards`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setWards(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Không tải được danh mục phường/xã. Vui lòng thử lại");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingWards(false);
      });
    return () => controller.abort();
  }, [value.provinceCode, retry]);
  return (
    <div className="shipping-address-fields">
      <p className="shipping-address-help">
        Địa chỉ giao hàng theo đơn vị hành chính sau sáp nhập
      </p>
      <div className="field-grid">
        <LocationPicker
          label="Tỉnh / thành phố"
          options={provinces}
          disabled={loading}
          placeholder={
            loading ? "Đang tải tỉnh/thành..." : "Tìm tỉnh/thành phố"
          }
          code={value.provinceCode}
          onSelect={(provinceCode) => {
            if (provinceCode === value.provinceCode) return;
            setWards([]);
            onChange({ ...value, provinceCode, wardCode: "" });
          }}
        />
        <LocationPicker
          key={value.provinceCode}
          label="Phường / xã / đặc khu"
          options={wards}
          disabled={!value.provinceCode || loadingWards || !wards.length}
          placeholder={
            !value.provinceCode
              ? "Chọn tỉnh/thành trước"
              : loadingWards
                ? "Đang tải phường/xã..."
                : "Tìm phường/xã/đặc khu"
          }
          code={value.wardCode}
          onSelect={(wardCode) => onChange({ ...value, wardCode })}
        />
      </div>
      <label>
        Địa chỉ cụ thể
        <input
          required
          autoComplete="address-line1"
          maxLength={250}
          value={value.addressLine}
          onChange={(e) => onChange({ ...value, addressLine: e.target.value })}
          placeholder="Số nhà, tên đường, tòa nhà, tầng/căn hộ..."
        />
      </label>
      {error && (
        <p className="auth-error" role="alert">
          {error}{" "}
          <button type="button" onClick={() => setRetry((n) => n + 1)}>
            Tải lại danh mục
          </button>
        </p>
      )}
    </div>
  );
}

function LocationPicker({
  options,
  disabled,
  label,
  placeholder,
  code,
  onSelect,
}: {
  options: Location[];
  disabled: boolean;
  label: string;
  placeholder: string;
  code: string;
  onSelect: (code: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const selected = options.find((p) => p.code === code);
  const search = normalizeSearch(query ?? "").replace(/\s+/g, " ");
  const matches = options.filter((p) =>
    normalizeSearch(p.name).includes(search),
  );
  const current = matches[active];
  function close() {
    setOpen(false);
    setQuery(null);
    setActive(0);
  }
  function choose(p: Location) {
    onSelect(p.code);
    close();
  }
  useEffect(() => {
    if (open && current)
      document
        .getElementById(id + "-" + current.code)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, current, id]);
  return (
    <div className="province-picker">
      <label htmlFor={id}>{label}</label>
      <div className="province-control">
        <input
          id={id}
          role="combobox"
          required
          autoComplete="off"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={id + "-list"}
          aria-activedescendant={
            open && current ? id + "-" + current.code : undefined
          }
          disabled={disabled}
          placeholder={placeholder}
          value={query ?? selected?.name ?? ""}
          onFocus={(e) => {
            e.target.select();
            setOpen(true);
          }}
          onClick={(e) => {
            if (query === null) e.currentTarget.select();
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (code) onSelect("");
          }}
          onBlur={() => {
            if (search && matches.length === 1) choose(matches[0]);
            else close();
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              close();
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (current) choose(current);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              if (matches.length)
                setActive((i) =>
                  !open
                    ? 0
                    : (i + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
                      matches.length,
                );
            }
          }}
        />
        {open && (
          <ul
            role="listbox"
            aria-label={`Danh sách ${label}`}
            id={id + "-list"}
          >
            {matches.map((p, i) => (
              <li
                role="option"
                id={id + "-" + p.code}
                key={p.code}
                aria-selected={p.code === code}
                className={active === i ? "is-highlighted" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}
              >
                {p.name}
              </li>
            ))}
            {!matches.length && (
              <li role="presentation">Không tìm thấy kết quả</li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
