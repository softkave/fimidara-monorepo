import { useDeleteModal } from "@/components/hooks/useDeleteModal.tsx";
import { useFolderForm } from "@/components/hooks/useFolderForm.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownItems,
  IDropdownItem,
} from "@/components/ui/dropdown-items.tsx";
import { errorMessageNotificatition } from "@/components/utils/errorHandling";
import { useToast } from "@/hooks/use-toast.ts";
import { useWorkspaceFolderDeleteMutationHook } from "@/lib/hooks/mutationHooks";
import { Folder, stringifyFimidaraFolderpath } from "fimidara";
import { Ellipsis } from "lucide-react";
import React from "react";
import useTargetGrantPermissionModal from "../../../hooks/useTargetGrantPermissionModal";

export interface FolderMenuProps {
  folder: Folder;
  workspaceRootname: string;
  onScheduleDeleteSuccess: () => void;
}

enum MenuKeys {
  DeleteItem = "delete-item",
  UpdateItem = "update-item",
  GrantPermission = "grant-permission",
  CopyFolderId = "copy-folder-id",
  CopyFolderPath = "copy-folder-path",
}

const FolderMenu: React.FC<FolderMenuProps> = (props) => {
  const { folder, workspaceRootname, onScheduleDeleteSuccess } = props;
  const { toast } = useToast();
  const folderpath = stringifyFimidaraFolderpath(folder, workspaceRootname);
  const permissionsHook = useTargetGrantPermissionModal({
    workspaceId: folder.workspaceId,
    targetId: folder.resourceId,
    actionTargetType: "folder",
    actionType: "item",
  });
  const deleteHook = useWorkspaceFolderDeleteMutationHook({
    onSuccess(data, params) {
      toast({ title: "Folder scheduled for deletion" });
      onScheduleDeleteSuccess();
    },
    onError(error, params) {
      errorMessageNotificatition(error, "Error deleting folder", toast);
    },
  });

  const deleteModalHook = useDeleteModal({
    title: "Delete folder",
    description: `Are you sure you want to delete folder "${folder.name}"?`,
    onDelete: async () => {
      await deleteHook.runAsync({
        folderId: folder.resourceId,
        folderpath,
      });
    },
  });

  const formHook = useFolderForm({
    workspaceRootname,
    workspaceId: folder.workspaceId,
  });

  const onSelectMenuItem = (key: string) => {
    if (key === MenuKeys.DeleteItem) {
      deleteModalHook.setShow(true);
    } else if (key === MenuKeys.GrantPermission) {
      permissionsHook.toggle();
    } else if (key === MenuKeys.UpdateItem) {
      formHook.setFormOpen(folder);
    } else if (key === MenuKeys.CopyFolderId) {
      void navigator.clipboard.writeText(folder.resourceId);
      toast({ title: "Copied folder ID" });
    } else if (key === MenuKeys.CopyFolderPath) {
      void navigator.clipboard.writeText(folderpath);
      toast({ title: "Copied folder path" });
    }
  };

  const items: IDropdownItem[] = [
    {
      key: MenuKeys.UpdateItem,
      label: "Update Folder",
    },
    {
      key: MenuKeys.GrantPermission,
      label: "Permissions",
    },
    {
      key: MenuKeys.CopyFolderId,
      label: "Copy Folder ID",
    },
    {
      key: MenuKeys.CopyFolderPath,
      label: "Copy Folder Path",
    },
    {
      key: MenuKeys.DeleteItem,
      label: "Delete Folder",
    },
  ];

  return (
    <React.Fragment>
      <DropdownItems
        disabled={deleteHook.loading}
        items={items}
        onSelect={onSelectMenuItem}
        asChild
      >
        <Button variant="outline" size="icon">
          <Ellipsis className="w-4 h-4" />
        </Button>
      </DropdownItems>
      {permissionsHook.node}
      {deleteModalHook.node}
      {formHook.node}
    </React.Fragment>
  );
};

export default FolderMenu;
