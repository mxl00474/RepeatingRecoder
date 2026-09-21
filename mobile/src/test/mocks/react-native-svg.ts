import * as React from 'react';

type AnyProps = Record<string, unknown> & { children?: React.ReactNode };

function makeHostComponent(name: string) {
  const Component = React.forwardRef<unknown, AnyProps>((props, ref) =>
    React.createElement(
      name,
      { ...props, ref },
      props.children as React.ReactNode
    )
  );
  Component.displayName = name;
  return Component;
}

export const Svg = makeHostComponent('Svg');
export const Path = makeHostComponent('Path');
export const Rect = makeHostComponent('Rect');
export const Line = makeHostComponent('Line');
export const G = makeHostComponent('G');

export default Svg;
