export interface Student {
  _id: string;
  name: string;
  class: string;
  section: string;
  registerNo: string;
  username: string;
  photo: string;
  faceReferencePhotos?: string[];
  teacher: string;
  faceRecognitionConsent?: boolean;
}
