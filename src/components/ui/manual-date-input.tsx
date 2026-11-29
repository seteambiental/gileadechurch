import * as React from "react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isoDateToManual, manualDateToISO, maskManualDate } from "@/lib/manual-date";
import { parseLocalDate } from "@/lib/date-utils";
import { cn } from "@/lib/utils";

interface ManualDateInputProps extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type" | "min" | "max"> {
  value: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
}

export function ManualDateInput({
  value,
  onChange,
  min,
  max,
  className,
  disabled,
  ...props
}: ManualDateInputProps) {
  const [draft, setDraft] = React.useState(() => isoDateToManual(value));
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  const emitted = React.useRef(value);

  React.useEffect(() => {
    if (value !== emitted.current) {
      setDraft(isoDateToManual(value));
      emitted.current = value;
    }
  }, [value]);

  const selectedDate = value ? parseLocalDate(value) : undefined;
  const minDate = min ? parseLocalDate(min) : undefined;
  const maxDate = max ? parseLocalDate(max) : undefined;

  function selecionarNoCalendario(date: Date | undefined) {
    if (!date) return;
    const iso = format(date, "yyyy-MM-dd");
    setDraft(isoDateToManual(iso));
    emitted.current = iso;
    onChange?.(iso);
    setCalendarOpen(false);
  }

  return (
    <div className={cn("flex gap-2", className)}>
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={draft}
        disabled={disabled}
        className="flex-1"
        onChange={(event) => {
          const next = maskManualDate(event.target.value);
          const iso = manualDateToISO(next);
          const outsideRange = iso && ((min && iso < min) || (max && iso > max));
          event.target.setCustomValidity(
            next && (!iso || outsideRange) ? "Informe uma data válida no formato DD/MM/AAAA." : "",
          );
          setDraft(next);
          emitted.current = iso && !outsideRange ? iso : "";
          onChange?.(emitted.current);
        }}
      />
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            disabled={disabled}
            aria-label="Abrir calendário"
          >
            <CalendarIcon className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            selected={selectedDate && isValid(selectedDate) ? selectedDate : undefined}
            onSelect={selecionarNoCalendario}
            disabled={(date) => Boolean(
              (minDate && date < minDate) || (maxDate && date > maxDate)
            )}
            initialFocus
            locale={ptBR}
            captionLayout="dropdown"
            fromYear={1900}
            toYear={2100}
            className="pointer-events-auto"
            classNames={{
              vhidden: "sr-only",
              caption_dropdowns: "flex justify-center gap-2",
              dropdown: "absolute inset-0 z-10 w-full cursor-pointer opacity-0",
              dropdown_month: "relative inline-flex items-center",
              dropdown_year: "relative inline-flex items-center",
              dropdown_icon: "ml-1 h-3 w-3",
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
