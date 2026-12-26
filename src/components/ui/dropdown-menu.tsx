import * as Primitive from '@radix-ui/react-dropdown-menu';
import type { ComponentProps } from 'react';

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuSub = Primitive.Sub;
export const DropdownMenuRadioGroup = Primitive.RadioGroup;
export const DropdownMenuItemIndicator = Primitive.ItemIndicator;

export function DropdownMenuContent({
  className = '',
  sideOffset = 6,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        className={'actions-menu account-menu ' + className}
        sideOffset={sideOffset}
        collisionPadding={8}
        {...props}
      />
    </Primitive.Portal>
  );
}
export function DropdownMenuSubContent(props: ComponentProps<typeof Primitive.SubContent>) {
  return (
    <Primitive.Portal>
      <Primitive.SubContent
        className="actions-menu account-menu"
        sideOffset={4}
        collisionPadding={8}
        {...props}
      />
    </Primitive.Portal>
  );
}
export function DropdownMenuItem(props: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className="actions-menu-item" {...props} />;
}
export function DropdownMenuSubTrigger(props: ComponentProps<typeof Primitive.SubTrigger>) {
  return <Primitive.SubTrigger className="actions-menu-item" {...props} />;
}
export function DropdownMenuRadioItem(props: ComponentProps<typeof Primitive.RadioItem>) {
  return <Primitive.RadioItem className="actions-menu-item" {...props} />;
}
export function DropdownMenuCheckboxItem(props: ComponentProps<typeof Primitive.CheckboxItem>) {
  return <Primitive.CheckboxItem className="actions-menu-item" {...props} />;
}
export function DropdownMenuSeparator() {
  return <Primitive.Separator className="account-menu-separator" />;
}
