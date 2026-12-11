import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';

import { InputField, type InputFieldProps } from './input-field';

/** InputField bound to a react-hook-form field; shows the field's error. */
export function FormInput<T extends FieldValues, TOut extends FieldValues = T>({
  control,
  name,
  ...props
}: Omit<InputFieldProps, 'value' | 'onChangeText' | 'error'> & {
  control: Control<T, unknown, TOut>;
  name: Path<T>;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <InputField
          {...props}
          value={field.value as string}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}
