// ========================================================================
// WorkspaceTabBar Component - Madrasaqu TailAdmin Design
// Renders active tabs / bubbles (up to 10) with quick switching, overflow, & close
// ========================================================================

import React, { useState, useRef, useEffect } from 'react';
import { X, Layers, ChevronDown, Check } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { IconHelper } from '../common/IconHelper.js';
import { FloatingPortal } from '../common/FloatingPortal.js';

export const WorkspaceTabBar: React.FC = () => {
  const { tabs, activeTabId, activateTab, closeTab, maxTabs } = useWorkspace();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Scroll active tab into view when activeTabId changes
  useEffect(() => {
    const activeEl = scrollContainerRef.current?.querySelector(`[data-tab-id="${activeTabId}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId]);

  // Support smooth mouse wheel horizontal scroll
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0 && container.scrollWidth > container.clientWidth) {
        e.preventDefault();
        container.scrollLeft += e.deltaY;
      }
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <div className="flex items-center justify-between gap-2 select-none relative z-10">
      {/* Scrollable Tabs Row */}
      <div
        ref={scrollContainerRef}
        className="flex items-center gap-1.5 py-1 overflow-x-auto min-w-0 flex-1 scroll-smooth scrollbar-none"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {tabs.map(tab => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              onClick={() => activateTab(tab.id)}
              className={`group shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-all border ${
                isActive
                  ? 'bg-blue-50/90 dark:bg-blue-950/70 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 shadow-2xs font-semibold ring-1 ring-blue-500/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50/50 dark:hover:bg-slate-800 hover:border-blue-100 dark:hover:border-slate-700 hover:text-blue-700 dark:hover:text-blue-400 shadow-2xs'
              }`}
            >
              {isActive ? (
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
              ) : null}
              <span className={`shrink-0 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400'}`}>
                <IconHelper name={tab.icon} className="w-3.5 h-3.5" />
              </span>
              <span className="truncate max-w-[120px] sm:max-w-[150px]">{tab.title}</span>

              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="rounded-md p-0.5 text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors opacity-70 group-hover:opacity-100 shrink-0 ml-0.5"
                  title="Tutup tab modul"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Tab Switcher & Count Indicator */}
      <div className="shrink-0 flex items-center gap-1.5">
        {/* Quick Dropdown Toggle for Many Tabs (Open Workspaces) */}
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsDropdownOpen(prev => !prev)}
          aria-label="Daftar tab kerja terbuka"
          className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-medium transition-colors border shadow-2xs ${
            isDropdownOpen
              ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
          title="Daftar seluruh tab yang terbuka"
        >
          <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span className="font-mono text-[11px] tabular-nums font-semibold">{tabs.length}</span>
          <ChevronDown className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`} />
        </button>

        {/* Dropdown Menu rendered via Portal */}
        <FloatingPortal
          isOpen={isDropdownOpen}
          onClose={() => setIsDropdownOpen(false)}
          triggerRef={triggerRef}
          width={280}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between bg-slate-50/50 dark:bg-slate-850 rounded-t-2xl">
            <span>Tab Terbuka</span>
            <span className="font-mono text-[10px] px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-md font-semibold tabular-nums">
              {tabs.length} tab aktif
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {tabs.map(tab => {
              const isActive = tab.id === activeTabId;
              return (
                <div
                  key={tab.id}
                  onClick={() => {
                    activateTab(tab.id);
                    setIsDropdownOpen(false);
                  }}
                  className={`px-3 py-2 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate min-w-0">
                    <span className={`shrink-0 ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`}>
                      <IconHelper name={tab.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{tab.title}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    {tabs.length > 1 && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          closeTab(tab.id);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                        title="Tutup tab"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 rounded-b-2xl flex items-center justify-between">
            <span>Ruang Kerja Multitasking</span>
            <span className="font-mono font-medium text-blue-700 font-semibold">{tabs.length} aktif</span>
          </div>
        </FloatingPortal>
      </div>
    </div>
  );
};
