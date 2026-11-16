import type { OptionsActionSchema, OptionsFormFieldSchema, OptionsFormRowSchema } from '@/lib/app-config';
import type { SettingsData } from '@/lib/dashboard-types';
import { getOptionsFieldValue, updateSettingsByPath } from '@/lib/view-models';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldRow } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

type BoundAction = OptionsActionSchema & {
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
  status?: 'success' | 'error';
};

function renderFormField(
  settings: SettingsData,
  field: OptionsFormFieldSchema,
  onSettingsChange: (nextSettings: SettingsData) => void,
  options?: {
    getFieldValue?: (settings: SettingsData, path: OptionsFormFieldSchema['path']) => string | number | boolean | null | undefined;
    onFieldChange?: (path: OptionsFormFieldSchema['path'], value: string | boolean) => void;
  }
) {
  const resolveFieldValue = options?.getFieldValue ?? getOptionsFieldValue;

  const handleFieldChange = (value: string | boolean) => {
    if (options?.onFieldChange) {
      options.onFieldChange(field.path, value);
      return;
    }

    onSettingsChange(updateSettingsByPath(settings, field.path, value));
  };

  if (field.kind === 'switch') {
    return (
      <FieldRow key={field.path} className="justify-start gap-3">
        <Switch
          checked={Boolean(resolveFieldValue(settings, field.path))}
          onCheckedChange={handleFieldChange}
          disabled={field.disabled}
        />
        <div>
          <div className="text-sm font-medium text-foreground/85">{field.title}</div>
          <div className="text-xs text-muted-foreground">{field.description}</div>
        </div>
      </FieldRow>
    );
  }

  if (field.kind === 'select') {
    return (
      <Field key={field.path}>
        <FieldLabel>{field.label}</FieldLabel>
        <Select
          value={String(resolveFieldValue(settings, field.path))}
          onValueChange={handleFieldChange}
          disabled={field.disabled}
        >
          <SelectTrigger>
            <SelectValue placeholder={field.placeholder} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {field.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
    );
  }

  const rawValue = String(resolveFieldValue(settings, field.path) ?? '');

  return (
    <Field key={field.path}>
      <FieldLabel>{field.label}</FieldLabel>
      <Input
        type={field.inputType ?? 'text'}
        value={rawValue}
        placeholder={field.placeholder}
        onChange={(event) => handleFieldChange(event.target.value)}
        min={field.min}
        max={field.max}
        disabled={field.disabled}
      />
      {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
    </Field>
  );
}

export function OptionsFormRenderer({
  settings,
  schema,
  onSettingsChange,
  getFieldValue,
  onFieldChange,
}: {
  settings: SettingsData;
  schema: ReadonlyArray<OptionsFormRowSchema>;
  onSettingsChange: (nextSettings: SettingsData) => void;
  getFieldValue?: (settings: SettingsData, path: OptionsFormFieldSchema['path']) => string | number | boolean | null | undefined;
  onFieldChange?: (path: OptionsFormFieldSchema['path'], value: string | boolean) => void;
}) {
  return (
    <>
      {schema.map((row) => {
        if (row.kind === 'field') {
          return renderFormField(settings, row.field, onSettingsChange, { getFieldValue, onFieldChange });
        }

        return (
          <FieldGroup key={row.fields.map((field) => field.path).join('-')} className={row.columns}>
            {row.fields.map((field) => renderFormField(settings, field, onSettingsChange, { getFieldValue, onFieldChange }))}
          </FieldGroup>
        );
      })}
    </>
  );
}

/** 禁用态的默认外观：灰底、去掉描边与 hover，保持可读但不诱人点击 */
const DEFAULT_DISABLED_ACTION_CLASS =
  'border border-muted-foreground/25 bg-muted/45 text-muted-foreground opacity-100 shadow-none hover:bg-muted/45 hover:text-muted-foreground';

export function OptionsActionButtons({ actions }: { actions: ReadonlyArray<BoundAction> }) {
  return (
    <>
      {actions.map((action) => (
        <Button
          key={action.key}
          variant={action.variant}
          size={action.size}
          onClick={action.onClick}
          className={
            action.disabled && !action.loading
              ? [action.className, action.disabledClassName ?? DEFAULT_DISABLED_ACTION_CLASS].filter(Boolean).join(' ')
              : action.className
          }
          disabled={action.disabled || action.loading || !action.onClick}
          title={action.disabled && !action.loading ? (action.title ?? action.disabledHint) : action.title}
        >
          {action.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : action.status === 'success' ? <Check className="h-3.5 w-3.5 text-success" /> : action.status === 'error' ? <AlertCircle className="h-3.5 w-3.5 text-destructive" /> : <action.icon className={action.disabled ? 'h-3.5 w-3.5 text-muted-foreground/70' : 'h-3.5 w-3.5'} />} {action.label}
        </Button>
      ))}
    </>
  );
}
