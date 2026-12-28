import {IServerRequest} from '../contexts/types.js';
import {
  BaseTokenData,
  SessionAgent,
  kFimidaraResourceType,
} from '../definitions/system.js';
import {User} from '../definitions/user.js';
import {getNewIdForResource} from '../utils/resource.js';
import {kEndpointConstants} from './constants.js';

export interface IRequestContructorParams<T = any> {
  req?: IServerRequest | null;
  data?: T;
  incomingTokenData?: BaseTokenData | null;
  agent?: SessionAgent | null;
  user?: User | null;
  abortSignal?: AbortSignal;
}

export default class RequestData<T = any> {
  static fromExpressRequest(req: IServerRequest): RequestData<{}>;
  static fromExpressRequest<DataType = any>(
    req: IServerRequest,
    data: DataType,
    abortSignal?: AbortSignal
  ): RequestData<DataType>;
  static fromExpressRequest<DataType = any>(
    ...args: [IServerRequest] | [IServerRequest, DataType, AbortSignal?]
  ): RequestData<DataType> {
    const [req, data, abortSignal] = args;
    const requestData = new RequestData({
      req,
      data,
      abortSignal,
      incomingTokenData: req.auth,
    });

    return requestData;
  }

  static clone<T = undefined>(from: RequestData, data: T): RequestData<T> {
    return new RequestData({
      data,
      req: from.req,
      incomingTokenData: from.incomingTokenData,
      agent: from.agent,
      user: from.user,
      abortSignal: from.abortSignal,
    });
  }

  static merge<T>(from: RequestData, to: RequestData<T>) {
    return new RequestData<T>({
      req: from.req,
      data: to.data,
      incomingTokenData: from.incomingTokenData,
      agent: from.agent,
      user: from.user,
      abortSignal: from.abortSignal,
    });
  }

  requestId: string;
  req?: IServerRequest | null;
  data?: T;
  incomingTokenData?: BaseTokenData | null;
  user?: User | null;
  agent?: SessionAgent | null;
  abortSignal?: AbortSignal;

  constructor(arg?: IRequestContructorParams<T>) {
    this.requestId = getNewIdForResource(kFimidaraResourceType.EndpointRequest);
    if (!arg) return;

    this.req = arg.req;
    this.data = arg.data;
    this.incomingTokenData = arg.incomingTokenData;
    this.agent = arg.agent;
    this.user = arg.user;
    this.abortSignal = arg.abortSignal;
  }

  getIp() {
    if (this.req)
      return Array.isArray(this.req.ips) && this.req.ips.length > 0
        ? this.req.ips
        : [this.req.ip];
    return [];
  }

  getUserAgent() {
    if (this.req) return this.req.headers[kEndpointConstants.headers.userAgent];
    return null;
  }

  getSystemAuthId() {
    if (this.req) {
      return this.req.headers[kEndpointConstants.headers.interServerAuthSecret];
    }

    return null;
  }
}
