import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useSpeech } from "@/hooks/use-speech";
import { useVoiceLanguage } from "@/hooks/use-voice-language";
import type { Invoice } from "@/lib/api";
import { addOrder, addProduct, type BillLine, type Question } from "@/lib/bill";
import { thud } from "@/lib/feel";
import { makeBill, payBill, sampleShop } from "@/lib/sample-shop";
import { bestHearing, parseVoiceInvoice } from "@/lib/voice-invoice";

const LETTER_MS = 38;

/** Billing for a shop that exists only on this page. The rules are the app's own. */
export function useTryBilling() {
  const still = useReducedMotion();
  const [shop, setShop] = useState(sampleShop);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [method, setMethod] = useState<"UPI" | "Cash">("UPI");
  const [typed, setTyped] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [batch, setBatch] = useState(0);
  const [bills, setBills] = useState(0);
  const typing = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(typing.current), []);

  const paid = invoice?.status === "paid";
  const land = (before: BillLine[], after: BillLine[]) => {
    setLines(after);
    setFresh(
      after
        .filter((line) => before.find((old) => old.productId === line.productId)?.qty !== line.qty)
        .map((line) => line.productId),
    );
    setBatch((current) => current + 1);
  };
  const startNext = () => {
    setInvoice(null);
    setCustomerId(null);
    setLines([]);
    setQuestions([]);
    setFresh([]);
    setNotice(null);
    setMethod("UPI");
  };

  const take = (text: string) => {
    const said = text.trim();
    setTyped("");
    setNotice(null);
    if (!said) return;
    const order = parseVoiceInvoice(said, shop.customers, shop.products);
    if (order.action === "clear" || order.action === "next_customer") return startNext();
    if (order.action) return setNotice("Use the button below for that.");

    const before = invoice ? [] : lines;
    if (invoice) startNext();
    const result = addOrder(before, order, shop.products);
    if (order.customerId) setCustomerId(order.customerId);
    land(before, result.lines);
    setQuestions(result.questions);
  };
  const [language, setLanguage] = useVoiceLanguage();
  const speech = useSpeech(take, {
    language,
    choose: (guesses) => bestHearing(guesses, shop.customers, shop.products),
  });

  /** Types an example as a person would, so it is clear what the box is for. */
  const play = (example: string) => {
    clearInterval(typing.current);
    if (still) return take(example);
    let shown = 0;
    typing.current = setInterval(() => {
      shown += 1;
      setTyped(example.slice(0, shown));
      if (shown >= example.length) {
        clearInterval(typing.current);
        take(example);
      }
    }, LETTER_MS);
  };

  const answer = (add?: { productId: string; qty: number }) => {
    setQuestions((current) => current.slice(1));
    if (!add) return;
    const result = addProduct(lines, add.productId, add.qty, shop.products);
    land(lines, result.lines);
    if (result.question) setQuestions((current) => [result.question!, ...current]);
  };

  return {
    shop,
    customer: shop.customers.find((item) => item.id === customerId) ?? null,
    lines,
    question: questions[0],
    invoice,
    paid,
    method,
    typed,
    notice: speech.problem ?? notice,
    speech,
    language,
    setLanguage,
    fresh,
    batch,
    bills,
    setMethod,
    play,
    take,
    answer,
    startNext,
    type: (text: string) => {
      clearInterval(typing.current);
      setTyped(text);
    },
    pickCustomer: (id: string) => {
      setCustomerId(id);
      setNotice(null);
      if (questions[0]?.kind === "customer") answer();
    },
    add: (productId: string) => {
      const before = invoice ? [] : lines;
      if (invoice) startNext();
      land(before, addProduct(before, productId, 1, shop.products).lines);
    },
    changeQty: (productId: string, qty: number) => {
      setFresh([]);
      setLines((current) =>
        qty > 0
          ? current.map((line) => (line.productId === productId ? { ...line, qty } : line))
          : current.filter((line) => line.productId !== productId),
      );
    },
    changePrice: (productId: string, price: number) => {
      setFresh([]);
      setLines((current) =>
        current.map((line) => (line.productId === productId ? { ...line, price } : line)),
      );
    },
    create: () => {
      if (!customerId) return setNotice("Choose who is buying first.");
      const made = makeBill(shop, customerId, lines);
      setShop(made.shop);
      setInvoice(made.invoice);
      setQuestions([]);
      setBills((current) => current + 1);
    },
    markPaid: () => {
      if (!invoice) return;
      const settled = payBill(shop, invoice.id, method);
      setShop(settled.shop);
      setInvoice(settled.invoice);
      thud();
    },
  };
}

export type TryBilling = ReturnType<typeof useTryBilling>;
