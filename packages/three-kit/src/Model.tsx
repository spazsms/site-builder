import { useEffect, useEffectEvent, useState } from "react";
import { Mesh, type BufferGeometry, type Group, type Material } from "three";
import { loadModel } from "./loadModel.ts";

function dispose(model: Group) {
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    (object.geometry as BufferGeometry).dispose();
    for (const material of [object.material as Material | Material[]].flat()) material.dispose();
  });
}

/** Loads and shows a normalised model. Nothing is drawn until it has loaded. */
export function Model({
  url,
  onReady,
  onError,
}: {
  url: string;
  onReady?: (model: Group) => void;
  onError?: (error: unknown) => void;
}) {
  const [model, setModel] = useState<Group>();
  const ready = useEffectEvent((model: Group) => onReady?.(model));
  const fail = useEffectEvent((error: unknown) => onError?.(error));

  useEffect(() => {
    let stopped = false;
    let loaded: Group | undefined;
    loadModel(url).then(
      (next) => {
        if (stopped) return dispose(next);
        loaded = next;
        setModel(next);
        ready(next);
      },
      (error: unknown) => {
        if (!stopped) fail(error);
      },
    );
    return () => {
      stopped = true;
      setModel(undefined);
      if (loaded) dispose(loaded);
    };
  }, [url]);

  return model ? <primitive object={model} /> : null;
}
