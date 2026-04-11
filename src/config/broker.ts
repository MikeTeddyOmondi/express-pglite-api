import amqp, { Channel, ChannelModel, ConsumeMessage } from "amqplib";
import { tryCatchAsync, type Result } from "@locci/rusty-utils";

import { RABBITMQ_URL } from "./env.js";

export class MessageBroker {
  private brokerUrl: string;
  private connection: ChannelModel | null;
  private channel: Channel | null;

  constructor(brokerUrl: string) {
    this.brokerUrl = brokerUrl;
    this.connection = null;
    this.channel = null;
  }

  init(): Promise<Result<void, Error>> {
    return tryCatchAsync(async () => {
      this.connection = await amqp.connect(this.brokerUrl);
      this.channel = await this.connection.createChannel();
    });
  }

  createExchange(
    exchangeName: string,
    type: string,
  ): Promise<Result<void, Error>> {
    return tryCatchAsync(async () => {
      if (!this.channel) throw new Error("Channel not initialized");
      await this.channel.assertExchange(exchangeName, type, { durable: true });
    });
  }

  publish(
    exchange: string,
    routingKey: string,
    message: string | object,
  ): Promise<Result<void, Error>> {
    return tryCatchAsync(async () => {
      if (!this.channel) throw new Error("Channel not initialized");
      await this.channel.publish(
        exchange,
        routingKey,
        Buffer.from(JSON.stringify(message)),
        { persistent: true },
      );
    });
  }

  subscribe(
    exchange: string,
    queue: string,
    routingKey: string,
    callback: (msg: unknown) => void,
  ): Promise<Result<void, Error>> {
    return tryCatchAsync(async () => {
      if (!this.channel) throw new Error("Channel not initialized");
      await this.channel.assertQueue(queue, { durable: true });
      this.channel.bindQueue(queue, exchange, routingKey);
      this.channel.consume(queue, (msg: ConsumeMessage | null) => {
        if (msg && this.channel) {
          callback(JSON.parse(msg.content.toString()));
          this.channel.ack(msg);
        }
      });
    });
  }

  close(): Promise<Result<void, Error>> {
    return tryCatchAsync(async () => {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    });
  }
}

export function createBroker(brokerUrl: string): MessageBroker {
  return new MessageBroker(brokerUrl);
}

export const messageBroker = createBroker(RABBITMQ_URL);
