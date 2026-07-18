import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { normalizeLCLid } from "@/lib/lclid";

export function HouseholdSearch({
  placeholder = "Enter household number (e.g. 1043)",
  autoFocus,
}: {
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const id = normalizeLCLid(value);
        if (!id) {
          setError("Please enter a valid household number");
          return;
        }
        setError(null);
        navigate({ to: "/household/$LCLid", params: { LCLid: id } });
      }}
      className="w-full"
    >
      <div className="flex items-center gap-2 panel px-3 py-2">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <input
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          maxLength={10}
          placeholder={placeholder}
          className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          className="text-xs font-medium px-3 py-1.5 rounded-md border border-teal/40 text-teal hover:bg-teal/10 transition"
        >
          Fetch
        </button>
      </div>
      {error && <div className="text-xs text-[oklch(0.72_0.19_25)] mt-1.5 px-1">{error}</div>}
    </form>
  );
}
