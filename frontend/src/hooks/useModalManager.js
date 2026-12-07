import { useState, useEffect } from 'react';
import { isHostDialogOpen } from './useEscapeKey';

/** Which dialog is open (one at a time), their open/close handlers, and Escape to close. */
export function useModalManager() {
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [helpModalInitialTab, setHelpModalInitialTab] = useState('shortcuts');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isProjectManagerModalOpen, setIsProjectManagerModalOpen] = useState(false);
  const [isAdminHubOpen, setIsAdminHubOpen] = useState(false);
  const [isSaveAsModalOpen, setIsSaveAsModalOpen] = useState(false);
  const [isNewDrawingModalOpen, setIsNewDrawingModalOpen] = useState(false);
  const [isCopyDrawingModalOpen, setIsCopyDrawingModalOpen] = useState(false);
  const [copyDrawingSource, setCopyDrawingSource] = useState(null);
  const [activeModal, setActiveModal] = useState(null);
  const [projectManagerProjectId, setProjectManagerProjectId] = useState(null);

  const handleOpenHelpModal = (tab = 'shortcuts') => {
    setHelpModalInitialTab(tab);
    setIsHelpModalOpen(true);
    setActiveModal('help');
  };

  const handleCloseModal = () => {
    setIsHelpModalOpen(false);
    setIsAuthModalOpen(false);
    setIsProjectManagerModalOpen(false);
    setIsAdminHubOpen(false);
    setIsSaveAsModalOpen(false);
    setIsNewDrawingModalOpen(false);
    setIsCopyDrawingModalOpen(false);
    setActiveModal(null);
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || !activeModal || e.defaultPrevented) return;
      // Only the top dialog reacts: not with another dialog on top, and not while its action runs
      if (document.querySelectorAll('.modal-overlay').length > 1) return;
      if (isHostDialogOpen() || document.querySelector('.modal-overlay [aria-busy="true"]')) return;
      e.preventDefault();
      handleCloseModal();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeModal]);

  const handleOpenAdminHub = () => {
    setIsAdminHubOpen(true);
    setActiveModal('adminHub');
  };

  const handleOpenAuthModal = () => {
    setIsAuthModalOpen(true);
    setActiveModal('auth');
  };

  const handleOpenSaveAsModal = () => {
    setIsSaveAsModalOpen(true);
    setActiveModal('saveAs');
  };

  const handleOpenNewDrawingModal = () => {
    setIsNewDrawingModalOpen(true);
    setActiveModal('newDrawing');
  };

  // source: { id, title, project_id, hasUnsavedChanges } of the drawing to copy; replaces the Project Manager when it is open
  const handleOpenCopyDrawingModal = (source) => {
    setIsProjectManagerModalOpen(false);
    setCopyDrawingSource(source);
    setIsCopyDrawingModalOpen(true);
    setActiveModal('copyDrawing');
  };

  const handleOpenProjectManagerModal = (projectId = null) => {
    setProjectManagerProjectId(projectId);
    setIsProjectManagerModalOpen(true);
    setActiveModal('projectManager');
  };

  return {
    isHelpModalOpen, helpModalInitialTab, isAuthModalOpen, isProjectManagerModalOpen, isAdminHubOpen,
    isSaveAsModalOpen, isNewDrawingModalOpen, isCopyDrawingModalOpen, copyDrawingSource, activeModal, projectManagerProjectId,
    handleOpenHelpModal, handleCloseModal, handleOpenAdminHub, handleOpenAuthModal,
    handleOpenSaveAsModal, handleOpenNewDrawingModal, handleOpenCopyDrawingModal, handleOpenProjectManagerModal,
  };
}

export default useModalManager;
