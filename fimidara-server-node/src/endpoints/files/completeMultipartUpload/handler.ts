import {kSessionUtils} from '../../../contexts/SessionContext.js';
import {kIjxSemantic, kIjxUtils} from '../../../contexts/ijx/injectables.js';
import {kFimidaraPermissionActions} from '../../../definitions/permissionItem.js';
import {validate} from '../../../utils/validate.js';
import {queueCompleteMultipartUploadJob} from '../../jobs/queueFns/completeMultipartUpload.js';
import {extractPublicFile, getAndCheckFileAuthorization} from '../utils.js';
import {assertActiveUpload} from './session.js';
import {CompleteMultipartUploadEndpoint} from './types.js';
import {completeMultipartUploadJoiSchema} from './validation.js';

const completeMultipartUpload: CompleteMultipartUploadEndpoint =
  async reqData => {
    const data = validate(reqData.data, completeMultipartUploadJoiSchema);
    const agent = await kIjxUtils
      .session()
      .getAgentFromReq(
        reqData,
        kSessionUtils.permittedAgentTypes.api,
        kSessionUtils.accessScopes.api
      );

    const file = await kIjxSemantic.utils().withTxn(opts =>
      getAndCheckFileAuthorization({
        agent,
        opts,
        matcher: data,
        action: kFimidaraPermissionActions.uploadFile,
        incrementPresignedPathUsageCount: false,
      })
    );

    assertActiveUpload(file, data.clientMultipartId, file.internalMultipartId);
    const job = await queueCompleteMultipartUploadJob({
      clientMultipartId: data.clientMultipartId,
      internalMultipartId: file.internalMultipartId,
      workspaceId: file.workspaceId,
      fileId: file.resourceId,
      parts: data.parts,
      agent,
      requestId: reqData.requestId,
    });

    return {
      file: extractPublicFile(file, agent.agentId),
      jobId: job.resourceId,
    };
  };

export default completeMultipartUpload;
