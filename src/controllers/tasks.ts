import { eq } from "drizzle-orm";
import { v4 as uuid } from "uuid";
import { z } from "zod";
import type { Request, Response, NextFunction } from "express";
import {
  tryCatchAsync,
  matchResult,
  matchOption,
  some,
  none,
  type Option,
} from "@locci/rusty-utils";

import { tasks } from "../schema.js";
import { db } from "../config/database.js";
import { createError, logger } from "../utils.js";
import { messageBroker } from "../config/broker.js";

const taskBodySchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().min(1, "Description is required"),
});

export const getAllTasks = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = await tryCatchAsync(() => db.select().from(tasks));

  matchResult(result, {
    ok: (data) => {
      messageBroker.publish("logs", "logs.serviceId.info", {
        level: "info",
        service: "expressPgliteAPI",
        message: "Get All Tasks route log(s)",
      });
      logger.info("Task(s) read!");
      res.json({ success: true, message: "Task(s) read!", data });
    },
    err: (error) => {
      logger.error(`Error reading task(s): ${error.message}`);
      next(createError(500, `Error reading task(s): ${error.message}`));
    },
  });
};

export const getSingleTask = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { pid } = req.params;
  const result = await tryCatchAsync(() =>
    db.select().from(tasks).where(eq(tasks.public_id, pid)),
  );

  matchResult(result, {
    ok: (rows) => {
      const task: Option<(typeof rows)[number]> =
        rows.length > 0 ? some(rows[0]) : none;
      matchOption(task, {
        some: (t) =>
          res.json({ success: true, message: "Task(s) read!", data: t }),
        none: () => {
          logger.error(`Task(s): ${pid} not found!`);
          res
            .status(404)
            .json({ success: false, message: "Task(s) not found!" });
        },
      });
    },
    err: (error) => {
      logger.error(`Error reading task(s): ${error.message}`);
      next(createError(500, `Error reading task(s): ${error.message}`));
    },
  });
};

export const createTask = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const parsed = taskBodySchema.safeParse(req.body);
  if (!parsed.success) {
    logger.error("Error creating task(s): validation failed");
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { title, description } = parsed.data;
  const result = await tryCatchAsync(() =>
    db
      .insert(tasks)
      .values({ public_id: uuid(), title, description })
      .returning(),
  );

  matchResult(result, {
    ok: (data) => {
      logger.info("Task(s) created!");
      res
        .status(201)
        .json({ success: true, message: "Task(s) created!", data: data[0] });
    },
    err: (error) => {
      logger.error(`Error creating task(s): ${error.message}`);
      next(createError(500, `Error creating task(s): ${error.message}`));
    },
  });
};

export const updateTask = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { pid } = req.params;

  const parsed = taskBodySchema.safeParse(req.body);
  if (!parsed.success) {
    logger.error("Error updating task(s): validation failed");
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { title, description } = parsed.data;
  const result = await tryCatchAsync(() =>
    db
      .update(tasks)
      .set({ title, description })
      .where(eq(tasks.public_id, pid))
      .returning(),
  );

  matchResult(result, {
    ok: (data) => {
      logger.info(`Task(s): ${pid} updated!`);
      res.json({ success: true, message: "Task(s) updated!", data: data[0] });
    },
    err: (error) => {
      logger.error(`Error updating task(s): ${error.message}`);
      next(createError(500, `Error updating task(s): ${error.message}`));
    },
  });
};

export const completeTask = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { pid } = req.params;
  const result = await tryCatchAsync(async () => {
    const [current] = await db
      .select()
      .from(tasks)
      .where(eq(tasks.public_id, pid));
    return db
      .update(tasks)
      .set({ completed: !current.completed })
      .where(eq(tasks.public_id, pid))
      .returning();
  });

  matchResult(result, {
    ok: (data) => {
      logger.info(`Task(s): ${pid} completed!`);
      res.json({ success: true, message: "Task(s) completed!", data: data[0] });
    },
    err: (error) => {
      logger.error(`Error completing task(s): ${error.message}`);
      next(createError(500, `Error completing task(s): ${error.message}`));
    },
  });
};

export const deleteTask = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { pid } = req.params;
  const result = await tryCatchAsync(() =>
    db.delete(tasks).where(eq(tasks.public_id, pid)).returning(),
  );

  matchResult(result, {
    ok: (deleted) => {
      const task: Option<(typeof deleted)[number]> =
        deleted.length > 0 ? some(deleted[0]) : none;
      matchOption(task, {
        some: (t) =>
          res.json({
            success: true,
            message: `Task(s): ${pid} deleted!`,
            data: [t],
          }),
        none: () => {
          logger.error(`Task(s): ${pid} not found!`);
          res
            .status(404)
            .json({ success: false, message: `Task(s): ${pid} not found!` });
        },
      });
    },
    err: (error) => {
      logger.error(`Error deleting task(s): ${error.message}`);
      next(createError(500, `Error deleting task(s): ${error.message}`));
    },
  });
};
