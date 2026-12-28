import assert from 'assert';
import {kIjxSemantic} from '../../../contexts/ijx/injectables.js';
import {
  CompleteMultipartUploadJobParams,
  Job,
  kJobType,
} from '../../../definitions/job.js';
import {resolveBackendsMountsAndConfigs} from '../../fileBackends/mountUtils.js';
import {CompleteMultipartUploadInputPart} from '../../files/completeMultipartUpload/types.js';
import {handleLastMultipartUpload} from '../../files/uploadFile/multipart.js';
import {prepareMountFilepath} from '../../files/utils/prepareMountFilepath.js';
import {
  assertActiveUpload,
  withUploadLock,
} from '../../files/completeMultipartUpload/session.js';

export async function runCompleteMultipartUploadJob(
  job: Pick<Job, 'type' | 'params'>
) {
  assert.ok(job.type === kJobType.completeMultipartUpload);
  const completeParams = job.params as CompleteMultipartUploadJobParams;
  return withUploadLock(completeParams.fileId, async signal => {
    const file = await kIjxSemantic.file().getOneById(completeParams.fileId);
    assertActiveUpload(
      file,
      completeParams.clientMultipartId,
      completeParams.internalMultipartId
    );

    const {primaryMount, primaryBackend} =
      await resolveBackendsMountsAndConfigs({
        file,
        initPrimaryBackendOnly: true,
      });

    const mountFilepath = await prepareMountFilepath({primaryMount, file});
    const parts = (
      typeof completeParams.parts === 'string'
        ? JSON.parse(completeParams.parts)
        : completeParams.parts
    ) as CompleteMultipartUploadInputPart[];

    await handleLastMultipartUpload({
      file,
      primaryBackend,
      primaryMount,
      mountFilepath,
      signal,
      partNumsToUse: parts.map(part => ({part: part.part})),
      requestId: completeParams.requestId,
    });
  });
}
