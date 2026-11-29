import {z} from '../motion/schema';

export const itemsAtShape: {
  itemsAt: z.ZodOptional<z.ZodArray<z.ZodString>>;
  itemTimes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
} = {
  itemsAt: z.array(z.string()).optional(),
  itemTimes: z.array(z.number()).optional(),
};

export const itemTime = (times: number[] | undefined, i: number, fallback: number): number =>
  times && typeof times[i] === 'number' ? times[i] : fallback;
