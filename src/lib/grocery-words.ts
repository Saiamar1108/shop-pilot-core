/**
 * Real things people ask a kirana shop for. When one of these is heard and this shop does
 * not stock it, it is never billed as something that only sounds similar: kela (banana) is
 * not Coca Cola, and masoor is not Masoori rice.
 */
export const GROCERY_WORDS = new Set(
  (
    "bread horlicks bournvita complan boost ghee besan poha rava jaggery gud jeera cumin elaichi " +
    "cardamom cloves laung pepper hing ajwain rajma chana kabuli masoor urad pickle achar papad " +
    "vermicelli pasta ketchup sauce jam honey shahad vinegar mustard sarson coconut nariyal " +
    "banana kela grapes angoor lemon nimbu ginger adrak garlic lehsun cabbage gobi cauliflower " +
    "brinjal baingan peas matar beans cucumber kheera bhindi okra papaya guava watermelon orange " +
    "matchbox machis candle agarbatti incense battery bulb pen pencil notebook eraser broom " +
    "jhadu mop bucket sponge tissue napkin diaper pampers whisper stayfree razor gillette " +
    "vaseline ponds nivea lux dove cinthol rin tide ariel nirma ujala comfort sprite fanta " +
    "pepsi limca frooti maaza redbull kitkat fivestar gems perk eclairs oreo marie monaco " +
    "rusk toast bun pav idli dosa batter upma khakhra murukku makhana almonds badam cashew " +
    "kaju raisins kishmish dates khajur walnut cigarette lighter paan supari gutkha vicks " +
    "crocin bandaid cotton mosquito mortein phenyl chicken fish meat"
  ).split(" "),
);

/** Flavours and scents. "Lemon" alone is the fruit, even if a dish gel has it on the label. */
export const FLAVOURS = new Set(
  "lemon orange citrus olive masala mango strawberry rose mint".split(" "),
);
