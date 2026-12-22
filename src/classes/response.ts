import assert from 'assert';
import { Buffer } from 'buffer';
import { Readable } from 'stream';
import type { Response as NodeFetchResponseType, ResponseInit as NodeFetchResponseInit } from 'node-fetch';
import { NFCResponseMetadata } from '../types.js';
import { getNodeFetch } from '../helpers/node_fetch_imports.js';

async function createNFCResponseClass() {
  const { NodeFetchResponse } = await getNodeFetch();

  const responseInternalSymbol = Object.getOwnPropertySymbols(new NodeFetchResponse())[1];
  assert(responseInternalSymbol, 'Failed to get node-fetch responseInternalSymbol');

  return class NFCResponse extends NodeFetchResponse {
    public readonly isCacheMiss: boolean;

    static serializeMetaFromNodeFetchResponse(response: NodeFetchResponseType): NFCResponseMetadata {
      const metaData = {
        url: response.url,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers.raw(),
        size: response.size,
        counter: (response as any)[responseInternalSymbol!].counter as number,
      };

      return metaData;
    }

    static cacheMissResponse(
      url: string,
    ) {
      return new NFCResponse(
        Readable.from(Buffer.alloc(0)),
        {
          url,
          status: 504,
          statusText: 'Gateway Timeout',
          headers: {},
          size: 0,
          counter: 0,
        },
        async () => undefined,
        false,
      );
    }

    constructor(
      bodyStream: NodeJS.ReadableStream,
      metaData: Omit<NodeFetchResponseInit, 'headers'> & {
        url: string;
        size: number;
        counter: number;
        headers: Record<string, string[]>;
      },
      public readonly ejectFromCache: () => Promise<unknown>,
      public readonly returnedFromCache: boolean,
    ) {
      super(
        Readable.from(bodyStream),
        metaData as any, // eslint-disable-line @typescript-eslint/no-unsafe-argument
      );

      this.isCacheMiss = !returnedFromCache;
    }
  }
}

export type NFCResponseClass = Awaited<ReturnType<typeof createNFCResponseClass>>;
export type NFCResponse = InstanceType<NFCResponseClass>;

let cachedClass: NFCResponseClass | undefined;

export async function getNFCResponseClass() {
  if (!cachedClass) {
    cachedClass = await createNFCResponseClass();
  }

  return cachedClass;
}
