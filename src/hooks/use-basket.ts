import { useEffect, useState } from "react";
import { keepBasket, keptBasket, type Basket } from "@/lib/reorder";

/** The order being put together. Every page shares it, and it survives moving around. */
export function useBasket() {
  const [basket, setBasket] = useState<Basket>(keptBasket);
  useEffect(() => keepBasket(basket), [basket]);
  return [basket, setBasket] as const;
}
