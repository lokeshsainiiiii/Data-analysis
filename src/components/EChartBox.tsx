import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { ThemeMode } from '../types/insight';

interface EChartBoxProps {
  option: echarts.EChartsOption;
  theme: ThemeMode;
  className?: string;
}

export const EChartBox: React.FC<EChartBoxProps> = ({ option, theme, className = 'w-full h-52' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, theme === 'dark' ? 'dark' : undefined, {
      renderer: 'canvas',
    });
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(
      {
        backgroundColor: 'transparent',
        ...option,
      },
      { notMerge: true }
    );
  }, [option, theme]);

  return <div ref={containerRef} className={className} />;
};
