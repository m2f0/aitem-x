"use client";

import { useState, useEffect, createContext, useContext } from "react";
import { playSound } from "@/lib/sound";
import {
  MODEL_OPTIONS,
  getStoredModel,
  setStoredModel,
} from "@/lib/model-config";

const ModelContext = createContext<{ modelId: string; setModelId: (id: string) => void }>({
  modelId: "",
  setModelId: () => {},
});

export const useModelSelection = () => useContext(ModelContext);

export function ModelProvider({ children }: { children: React.ReactNode }) {
  const [modelId, setModelIdState] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setModelIdState(getStoredModel());
    setMounted(true);
  }, []);

  const setModelId = (id: string) => {
    setStoredModel(id);
    setModelIdState(id);
    playSound("click");
  };

  return (
    <ModelContext.Provider value={{ modelId: mounted ? modelId : "", setModelId }}>
      {children}
    </ModelContext.Provider>
  );
}

export function ModelBar() {
  const { modelId, setModelId } = useModelSelection();

  return (
    <div className="model-bar">
      <span className="model-bar__label">MODELO:</span>
      <select
        className="model-bar__select"
        value={modelId}
        onChange={(e) => setModelId(e.target.value)}
        title="Selecione o modelo para os agentes"
      >
        {MODEL_OPTIONS.map((opt) => (
          <option key={opt.id || "default"} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
