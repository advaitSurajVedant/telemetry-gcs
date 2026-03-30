/* eslint-disable @typescript-eslint/no-explicit-any */
declare module "react-grid-layout" {
  import * as React from "react";

  export interface Layout {
    i: string;
    x: number;
    y: number;
    w: number;
    h: number;
    minW?: number;
    maxW?: number;
    minH?: number;
    maxH?: number;
    static?: boolean;
    isDraggable?: boolean;
    isResizable?: boolean;
    moved?: boolean;
  }

  export interface Layouts {
    [breakpoint: string]: Layout[];
  }

  export interface ReactGridLayoutProps {
    className?: string;
    style?: React.CSSProperties;
    width: number;
    autoSize?: boolean;
    cols?: number;
    draggableCancel?: string;
    draggableHandle?: string;
    compactType?: "vertical" | "horizontal" | null;
    layout?: Layout[];
    rowHeight?: number;
    isDraggable?: boolean;
    isResizable?: boolean;
    isBounded?: boolean;
    useCSSTransforms?: boolean;
    onLayoutChange?: (layout: Layout[]) => void;
    onDragStart?: (...args: any[]) => void;
    onDrag?: (...args: any[]) => void;
    onDragStop?: (...args: any[]) => void;
    onResizeStart?: (...args: any[]) => void;
    onResize?: (...args: any[]) => void;
    onResizeStop?: (...args: any[]) => void;
    children?: React.ReactNode;
  }

  export interface ResponsiveProps extends Omit<ReactGridLayoutProps, "cols"> {
    breakpoints?: { [key: string]: number };
    cols?: { [key: string]: number };
    layouts?: Layouts;
    onBreakpointChange?: (breakpoint: string, cols: number) => void;
    onLayoutChange?: (layout: Layout[], layouts: Layouts) => void;
    onWidthChange?: (
      containerWidth: number,
      margin: [number, number],
      cols: number,
      containerPadding: [number, number] | null
    ) => void;
  }

  export function useContainerWidth(options?: {
    measureBeforeMount?: boolean;
    initialWidth?: number;
  }): { containerRef: React.RefObject<HTMLDivElement | null>; width: number };

  export function useGridLayout(options: any): any;
  export function useResponsiveLayout(options: any): any;

  export const ResponsiveGridLayout: React.ComponentType<ResponsiveProps>;
  export const Responsive: React.ComponentType<ResponsiveProps>;
  export const GridLayout: React.ComponentType<ReactGridLayoutProps>;

  export default GridLayout;
}
